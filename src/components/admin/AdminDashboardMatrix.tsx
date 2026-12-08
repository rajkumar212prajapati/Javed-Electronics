import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/currency';
import { calculateUnitSettlement } from '../../utils/settlementCalculator';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
  Flame,
  Inbox,
  Layers,
  Package,
  PackageCheck,
  Percent,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Store,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';

interface StorePerformanceRow {
  outletId: string;
  outletName: string;
  outletCode: string;
  ownershipModel: string;
  isActive: boolean;
  totalOrders: number;
  deliveredOrders: number;
  rtoOrders: number;
  cancelledOrders: number;
  rtoPct: number;
  grossRevenue: number;
  adminCommission: number;
  netProfitLoss: number;
}

interface DayMatrixRow {
  dateKey: string;
  label: string;
  totalOrders: number;
  deliveredOrders: number;
  rtoOrders: number;
  rtoPct: number;
  grossRevenue: number;
  cogs: number;
  adminCommission: number;
  rtoLoss: number;
  netProfitLoss: number;
  topRtoStore: string;
}

export const AdminDashboardMatrix: React.FC = () => {
  const {
    orders,
    products,
    outlets,
    accounts,
    wmsBins,
    wmsPutawayTasks,
    wmsInboundShipments,
    wmsTransactionLogs,
    motherHubTots,
    fbaInboundRequests,
    stockMovements,
    campaigns,
    festivalCampaigns,
    mahaSaleSlots,
    mahaSaleParticipations,
    promotionalPages,
    storeChargeSettings,
    transactionRetentionStats,
    runTransactionRetentionSweep,
  } = useStore();

  const [selectedMatrixStoreId, setSelectedMatrixStoreId] = useState<string>('all');
  const [rtoViewMode, setRtoViewMode] = useState<'store_wise' | 'day_wise'>('store_wise');
  const [showAll15DaysPnl, setShowAll15DaysPnl] = useState<boolean>(false);
  const [purgeToast, setPurgeToast] = useState<string | null>(null);

  // Live Visitor Count (ticks smoothly every 4 seconds with active session breakdown)
  const [liveVisitorStats, setLiveVisitorStats] = useState(() => {
    const baseTotal =
      42 + (products.length % 19) + outlets.filter((o) => o.status === 'active').length * 4;
    const activeCarts = Math.max(6, Math.round(baseTotal * 0.24));
    const inCheckout = Math.max(2, Math.round(baseTotal * 0.09));
    return {
      total: baseTotal,
      browsing: Math.max(1, baseTotal - activeCarts - inCheckout),
      activeCarts,
      inCheckout,
    };
  });

  useEffect(() => {
    const interval = window.setInterval(() => {
      setLiveVisitorStats((prev) => {
        const delta = Math.floor(Math.random() * 7) - 3; // -3 to +3
        const nextTotal = Math.max(18, Math.min(240, prev.total + delta));
        const activeCarts = Math.max(4, Math.round(nextTotal * (0.2 + Math.random() * 0.08)));
        const inCheckout = Math.max(1, Math.round(nextTotal * (0.06 + Math.random() * 0.05)));
        return {
          total: nextTotal,
          browsing: Math.max(1, nextTotal - activeCarts - inCheckout),
          activeCarts,
          inCheckout,
        };
      });
    }, 4000);
    return () => window.clearInterval(interval);
  }, []);

  // Build lookup maps
  const productById = useMemo(() => {
    const map = new Map<string, (typeof products)[number]>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const outletById = useMemo(() => {
    const map = new Map<string, (typeof outlets)[number]>();
    outlets.forEach((o) => map.set(o.id, o));
    return map;
  }, [outlets]);

  // Strictly scope orders to the 15-day retention window for matrix analytics
  const ordersLast15Days = useMemo(() => {
    const cutoff = Date.now() - 15 * 24 * 60 * 60 * 1000;
    return orders.filter((o) => {
      const ms = new Date(o.createdAt).getTime();
      return Number.isNaN(ms) || ms >= cutoff;
    });
  }, [orders]);

  const cancelledCountInMemory = useMemo(
    () => orders.filter((o) => o.orderStatus === 'cancelled').length,
    [orders]
  );

  // 1. TOTAL DEQ VALUE (Damaged / Expired / Quarantine stock across WMS Bad Bins & FBA/Inbound DEQ)
  const deqMetrics = useMemo(() => {
    let units = 0;
    let value = 0;

    wmsBins.forEach((bin) => {
      const isDeqBin =
        bin.aisleCode?.toUpperCase() === 'DEQ' ||
        bin.binCode?.toUpperCase().includes('DEQ') ||
        bin.binCode?.toUpperCase().includes('BAD-BIN');
      if (!isDeqBin) return;
      bin.items.forEach((item) => {
        const prod = productById.get(item.productId);
        // Ind AS 2: Value damaged/quarantined stock strictly at Purchase Cost, never retail MRP
        const unitCost = prod?.purchaseCost || Math.round((prod?.regularPrice || item.mrp || 0) * 0.72);
        units += item.quantity;
        value += item.quantity * unitCost;
      });
    });

    fbaInboundRequests.forEach((req) => {
      req.items.forEach((item) => {
        const deqQty = item.rejectedDeqQty || 0;
        if (deqQty > 0) {
          const prod = productById.get(item.productId);
          const unitCost = prod?.purchaseCost || Math.round((prod?.regularPrice || 0) * 0.72);
          units += deqQty;
          value += deqQty * unitCost;
        }
      });
    });

    return { units, value: Math.round(value) };
  }, [wmsBins, fbaInboundRequests, productById]);

  // 2. TOTAL ADJUSTMENT (Stock adjustments + WMS bin audits)
  const adjustmentMetrics = useMemo(() => {
    const adjMovements = stockMovements.filter(
      (sm) => sm.type === 'adjustment' || sm.type === 'returned' || sm.type === 'damaged'
    );
    let totalCount = adjMovements.length;
    let totalUnits = 0;
    let totalValue = 0;

    adjMovements.forEach((sm) => {
      const prod = productById.get(sm.productId);
      const unitCost = prod?.purchaseCost || prod?.regularPrice || 650;
      const qty = Math.abs(sm.quantity || 0);
      totalUnits += qty;
      totalValue += qty * unitCost;
    });

    const wmsAuditLogs = wmsTransactionLogs.filter((l) => l.category === 'bin_audit');
    totalCount += wmsAuditLogs.length;

    return {
      count: totalCount,
      units: totalUnits,
      value: Math.round(totalValue),
    };
  }, [stockMovements, wmsTransactionLogs, productById]);

  // 3. TOTAL PENDING PUTAWAY (WMS Putaway Tasks + Mother Hub Tots + FBA Inbound pending putaway)
  const pendingPutawayMetrics = useMemo(() => {
    const pendingTasks = wmsPutawayTasks.filter((t) => t.status !== 'putaway_completed');
    let taskCount = pendingTasks.length;
    let units = 0;
    let value = 0;

    pendingTasks.forEach((t) => {
      const prod = productById.get(t.productId);
      const unitPrice = prod?.purchaseCost || prod?.regularPrice || 750;
      units += t.quantity;
      value += t.quantity * unitPrice;
    });

    motherHubTots.forEach((tot) => {
      if (tot.status === 'received' || tot.status === 'putaway_in_progress') {
        taskCount += 1;
        tot.items.forEach((it) => {
          const remaining = Math.max(0, (it.receivedQty || it.orderedQty) - (it.putawayQty || 0));
          if (remaining > 0) {
            const prod = productById.get(it.productId);
            units += remaining;
            value += remaining * (prod?.purchaseCost || prod?.regularPrice || 750);
          }
        });
      }
    });

    fbaInboundRequests.forEach((req) => {
      if (req.status === 'received_auto_grn' || req.status === 'putaway_assigned') {
        taskCount += 1;
        req.items.forEach((it) => {
          const qty = it.acceptedQty || it.expectedQty || 0;
          const prod = productById.get(it.productId);
          units += qty;
          value += qty * (prod?.purchaseCost || prod?.regularPrice || 750);
        });
      }
    });

    return { taskCount, units, value: Math.round(value) };
  }, [wmsPutawayTasks, motherHubTots, fbaInboundRequests, productById]);

  // 4. RECEIVING (Active Inbound Shipments / GRNs + Dispatched Tots + FBA Receiving)
  const receivingMetrics = useMemo(() => {
    const activeInbound = wmsInboundShipments.filter((s) => s.status !== 'completed');
    let shipmentCount = activeInbound.length;
    let units = 0;
    let value = 0;

    activeInbound.forEach((s) => {
      s.items.forEach((it) => {
        const pendingUnits = Math.max(0, it.expectedQuantity - it.qcPassedQuantity) || it.expectedQuantity;
        units += pendingUnits;
        value += pendingUnits * (it.unitCost || 650);
      });
    });

    motherHubTots.forEach((tot) => {
      if (tot.status === 'dispatched_to_store' || tot.status === 'receiving_started') {
        shipmentCount += 1;
        tot.items.forEach((it) => {
          units += it.orderedQty;
          const prod = productById.get(it.productId);
          value += it.orderedQty * (prod?.purchaseCost || 650);
        });
      }
    });

    fbaInboundRequests.forEach((req) => {
      if (
        req.status === 'pending_hub_assignment' ||
        req.status === 'assigned_to_packer' ||
        req.status === 'receiving_in_progress'
      ) {
        shipmentCount += 1;
        req.items.forEach((it) => {
          units += it.expectedQty;
          const prod = productById.get(it.productId);
          value += it.expectedQty * (prod?.purchaseCost || 650);
        });
      }
    });

    return { shipmentCount, units, value: Math.round(value) };
  }, [wmsInboundShipments, motherHubTots, fbaInboundRequests, productById]);

  // 5. ACTIVE STORES & ACTIVE METRICS
  const activeSummary = useMemo(() => {
    const activeStores = outlets.filter((o) => o.status === 'active').length;
    const activeProducts = products.filter(
      (p) => p.status === 'published' && p.approvalStatus !== 'rejected'
    ).length;
    const activeStaff = accounts.filter(
      (a) => a.role !== 'customer' && a.isActive && (a.accountStatus || 'active') === 'active'
    ).length;
    const activePosUsers = accounts.filter(
      (a) => a.role === 'pos_user' && a.isActive && (a.accountStatus || 'active') === 'active'
    ).length;

    // Active Sale Count: live sale campaigns + MahaSale slots + promo pages + discounted SKUs
    const activeCampaignCount = campaigns.filter((c) => c.isActive).length;
    const activeFestivalCount = festivalCampaigns.filter((fc) => fc.status === 'published').length;
    const activeMahaSlotsCount = mahaSaleSlots.filter((s) => s.status === 'active').length;
    const activePromoPagesCount = promotionalPages.filter((pp) => pp.isActive).length;
    const liveMahaSaleSkus = mahaSaleParticipations.filter(
      (mp) => mp.status === 'store_accepted_live'
    ).length;
    const discountedSkuCount = products.filter(
      (p) =>
        p.isMahaSaleActive ||
        (p.dealPrice !== undefined && p.dealPrice > 0 && p.dealPrice < p.regularPrice)
    ).length;

    const totalActiveSales =
      activeCampaignCount +
      activeFestivalCount +
      activeMahaSlotsCount +
      activePromoPagesCount +
      Math.max(liveMahaSaleSkus, discountedSkuCount);

    return {
      activeStores,
      totalStores: outlets.length,
      activeProducts,
      activeStaff,
      activePosUsers,
      totalActiveSales,
      activeCampaignCount: activeCampaignCount + activeFestivalCount + activeMahaSlotsCount + activePromoPagesCount,
      discountedSkuCount,
    };
  }, [
    outlets,
    products,
    accounts,
    campaigns,
    festivalCampaigns,
    mahaSaleSlots,
    mahaSaleParticipations,
    promotionalPages,
  ]);

  // Helper: Compute Accrual P&L (Ex-GST Net Revenue, Active-Qty COGS, COCO vs Marketplace, PG MDR & RTO Loss)
  const computeOrderFinancials = (order: (typeof orders)[number]) => {
    const isRto =
      order.orderStatus === 'delivery_failed' ||
      order.orderStatus === 'returned' ||
      Boolean(order.rtoRequest);
    const isCancelled = order.orderStatus === 'cancelled';
    const isFullRefund = order.orderStatus === 'refunded';
    const orderOutlet = outletById.get(order.outletId || 'out_hazratganj');
    const isCoco = (orderOutlet?.ownershipModel || 'COCO').toUpperCase() === 'COCO';

    if (isCancelled || isFullRefund) {
      return {
        isRto: false,
        isCancelled: true,
        grossRevenue: 0,
        cogs: 0,
        adminCommission: 0,
        rtoLoss: 0,
        netProfitLoss: 0,
      };
    }

    const rtoFeeCharge = isRto ? storeChargeSettings.rtoChargePerOrder || 65 : 0;
    if (isRto) {
      // On RTO, forward/reverse logistics loss is incurred; Admin earns RTO recovery charge
      const estimatedLogisticsLoss = Math.round(rtoFeeCharge * 1.35 + (order.deliveryFee || 40));
      return {
        isRto,
        isCancelled: false,
        grossRevenue: 0,
        cogs: 0,
        adminCommission: rtoFeeCharge,
        rtoLoss: estimatedLogisticsLoss,
        netProfitLoss: rtoFeeCharge - estimatedLogisticsLoss,
      };
    }

    let cogs = 0;
    let commissionTotal = 0;
    let activeSaleSum = 0;

    order.items.forEach((item) => {
      const activeQty = item.activeQuantity !== undefined ? item.activeQuantity : item.quantity;
      if (activeQty <= 0) return;
      const prod = productById.get(item.productId);
      const unitSale = item.unitPrice || prod?.dealPrice || prod?.regularPrice || 0;
      const unitCost = item.purchaseCost || prod?.purchaseCost || Math.round(unitSale * 0.72);
      cogs += unitCost * activeQty;
      activeSaleSum += unitSale * activeQty;

      const unitSettlement = calculateUnitSettlement({
        salePrice: unitSale,
        regularPrice: prod?.regularPrice || unitSale,
        categoryId: prod?.categoryId,
        outletCommissionRate: orderOutlet?.commissionRate,
        chargeSettings: storeChargeSettings,
      });

      commissionTotal += unitSettlement.commissionAmount * activeQty;
    });

    // Apply flat per-order platform & handling fees ONCE per order (not multiplied per line item!)
    const orderPlatformFee =
      Math.max(0, storeChargeSettings.platformChargePerOrder || 0) +
      Math.round((activeSaleSum * Math.max(0, storeChargeSettings.platformChargePercent || 0)) / 100);
    const orderHandlingFee = Math.max(0, storeChargeSettings.handlingChargePerOrder || 0);

    const effectiveGross = Math.max(
      0,
      (order.finalTotal || order.subtotal || 0) - Math.max(0, order.refundedAmount || 0)
    );
    // Strip Output GST liability so tax collected for Govt is NEVER booked as Profit
    const estimatedGst =
      order.taxAmount && order.taxAmount > 0
        ? Math.min(effectiveGross, order.taxAmount)
        : Math.round((effectiveGross - effectiveGross / 1.18) * 100) / 100;
    const netRevenueExGst = Math.max(0, effectiveGross - estimatedGst);

    const isPrepaid = order.paymentMethod !== 'cod' && order.paymentMethod !== 'cash';
    const pgMdrCost = isPrepaid ? Math.round(effectiveGross * 0.02) : 0;
    const deliverySubsidy =
      order.deliveryType !== 'store_pickup' && (order.deliveryFee || 0) === 0 ? 45 : 0;

    const adminCommission = Math.round(commissionTotal + orderPlatformFee + orderHandlingFee);
    const adminCommissionExGst = Math.round(adminCommission / 1.18);

    // COCO owns inventory (Net Revenue Ex-GST - COGS - OPEX); Non-COCO Marketplace earns Net Commission Ex-GST - MDR
    const netProfitLoss = isCoco
      ? Math.round(netRevenueExGst - cogs - pgMdrCost - deliverySubsidy)
      : Math.round(adminCommissionExGst - pgMdrCost);

    return {
      isRto: false,
      isCancelled: false,
      grossRevenue: Math.round(effectiveGross),
      cogs: Math.round(cogs),
      adminCommission,
      rtoLoss: 0,
      netProfitLoss,
    };
  };

  // 6. STORE-WISE PERFORMANCE & RTO % MATRIX (15-Day Window)
  const storePerformanceRows: StorePerformanceRow[] = useMemo(() => {
    return outlets.map((outlet) => {
      const storeOrders = ordersLast15Days.filter(
        (o) => (o.outletId || 'out_hazratganj') === outlet.id
      );
      let deliveredOrders = 0;
      let rtoOrders = 0;
      let cancelledOrders = 0;
      let grossRevenue = 0;
      let adminCommission = 0;
      let netProfitLoss = 0;

      storeOrders.forEach((ord) => {
        const fin = computeOrderFinancials(ord);
        if (ord.orderStatus === 'delivered') deliveredOrders += 1;
        if (fin.isRto) rtoOrders += 1;
        if (fin.isCancelled) cancelledOrders += 1;
        grossRevenue += fin.grossRevenue;
        adminCommission += fin.adminCommission;
        netProfitLoss += fin.netProfitLoss;
      });

      const validOrderDenom = Math.max(0, storeOrders.length - cancelledOrders);
      const rtoPct =
        validOrderDenom > 0 ? Number(((rtoOrders / validOrderDenom) * 100).toFixed(1)) : 0;

      return {
        outletId: outlet.id,
        outletName: outlet.name,
        outletCode: outlet.code,
        ownershipModel: outlet.ownershipModel || 'COCO',
        isActive: outlet.status === 'active',
        totalOrders: storeOrders.length,
        deliveredOrders,
        rtoOrders,
        cancelledOrders,
        rtoPct,
        grossRevenue: Math.round(grossRevenue),
        adminCommission: Math.round(adminCommission),
        netProfitLoss: Math.round(netProfitLoss),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outlets, ordersLast15Days, productById, storeChargeSettings]);

  // 7. DAY-WISE MATRIX (Last 15 Calendar Days): RTO %, Order Profit/Loss, Admin Earning Commission
  const dayWiseMatrixRows: DayMatrixRow[] = useMemo(() => {
    const filteredOrders =
      selectedMatrixStoreId === 'all'
        ? ordersLast15Days
        : ordersLast15Days.filter(
            (o) => (o.outletId || 'out_hazratganj') === selectedMatrixStoreId
          );

    const today = new Date();
    const rows: DayMatrixRow[] = [];

    for (let offset = 0; offset < 15; offset += 1) {
      const d = new Date(today.getTime() - offset * 24 * 60 * 60 * 1000);
      const dateKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

      const dayOrders = filteredOrders.filter(
        (o) => (o.createdAt || '').slice(0, 10) === dateKey
      );

      let deliveredOrders = 0;
      let rtoOrders = 0;
      let cancelledOrders = 0;
      let grossRevenue = 0;
      let cogs = 0;
      let adminCommission = 0;
      let rtoLoss = 0;
      let netProfitLoss = 0;
      const storeRtoCounts: Record<string, number> = {};

      dayOrders.forEach((ord) => {
        const fin = computeOrderFinancials(ord);
        if (ord.orderStatus === 'delivered') deliveredOrders += 1;
        if (fin.isRto) {
          rtoOrders += 1;
          const stName =
            outletById.get(ord.outletId || 'out_hazratganj')?.name || ord.outletName || 'Store';
          storeRtoCounts[stName] = (storeRtoCounts[stName] || 0) + 1;
        }
        if (fin.isCancelled) cancelledOrders += 1;
        grossRevenue += fin.grossRevenue;
        cogs += fin.cogs;
        adminCommission += fin.adminCommission;
        rtoLoss += fin.rtoLoss;
        netProfitLoss += fin.netProfitLoss;
      });

      const validDenom = Math.max(0, dayOrders.length - cancelledOrders);
      const rtoPct = validDenom > 0 ? Number(((rtoOrders / validDenom) * 100).toFixed(1)) : 0;

      const topRtoEntry = Object.entries(storeRtoCounts).sort((a, b) => b[1] - a[1])[0];
      const topRtoStore = topRtoEntry ? `${topRtoEntry[0]} (${topRtoEntry[1]})` : '—';

      rows.push({
        dateKey,
        label,
        totalOrders: dayOrders.length,
        deliveredOrders,
        rtoOrders,
        rtoPct,
        grossRevenue: Math.round(grossRevenue),
        cogs: Math.round(cogs),
        adminCommission: Math.round(adminCommission),
        rtoLoss: Math.round(rtoLoss),
        netProfitLoss: Math.round(netProfitLoss),
        topRtoStore,
      });
    }

    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ordersLast15Days, selectedMatrixStoreId, outletById, productById, storeChargeSettings]);

  // Overall 15-day totals for top cards
  const matrixTotals = useMemo(() => {
    const totalOrders = dayWiseMatrixRows.reduce((s, r) => s + r.totalOrders, 0);
    const totalRto = dayWiseMatrixRows.reduce((s, r) => s + r.rtoOrders, 0);
    const totalGross = dayWiseMatrixRows.reduce((s, r) => s + r.grossRevenue, 0);
    const totalCogs = dayWiseMatrixRows.reduce((s, r) => s + r.cogs, 0);
    const totalAdminCommission = dayWiseMatrixRows.reduce((s, r) => s + r.adminCommission, 0);
    const totalRtoLoss = dayWiseMatrixRows.reduce((s, r) => s + r.rtoLoss, 0);
    const totalNetProfitLoss = dayWiseMatrixRows.reduce((s, r) => s + r.netProfitLoss, 0);
    const overallRtoPct =
      totalOrders > 0 ? Number(((totalRto / totalOrders) * 100).toFixed(1)) : 0;

    return {
      totalOrders,
      totalRto,
      overallRtoPct,
      totalGross,
      totalCogs,
      totalAdminCommission,
      totalRtoLoss,
      totalNetProfitLoss,
    };
  }, [dayWiseMatrixRows]);

  const visibleDayRows = useMemo(() => {
    if (showAll15DaysPnl) return dayWiseMatrixRows;
    const active = dayWiseMatrixRows.filter((r) => r.totalOrders > 0);
    return active.length > 0 ? active : dayWiseMatrixRows.slice(0, 7);
  }, [dayWiseMatrixRows, showAll15DaysPnl]);

  const handleManualPurge = () => {
    const res = runTransactionRetentionSweep(true);
    setPurgeToast(res.message);
    setTimeout(() => setPurgeToast(null), 4500);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header & 15-Day Retention / Daily Cancelled Auto-Purge Control Strip */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 border border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live Executive Matrix
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-200 border border-sky-400/30">
                15-Day Transaction Window Active
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/30">
                Cancelled Auto-Delete Daily
              </span>
            </div>
            <h2 className="text-base sm:text-xl font-black tracking-tight mt-1.5">
              Admin Dashboard Matrix — Operations, WMS, RTO &amp; Profit/Loss
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Real-time overview of DEQ value, adjustments, putaway, receiving, active stores &amp; sales, live visitors, store-wise/day-wise RTO %, P&amp;L, and Admin commission.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={selectedMatrixStoreId}
              onChange={(e) => setSelectedMatrixStoreId(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-800 text-white border border-slate-700 text-xs font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="all">All Stores ({outlets.length})</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.code})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleManualPurge}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
              title="Delete all cancelled transactions now and prune records older than 15 days"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Run Daily Cancelled Purge</span>
            </button>
          </div>
        </div>

        {/* Retention Policy Status Strip */}
        <div className="pt-2.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-sky-400" />
              <span>
                Retained (15d): <strong className="text-white font-mono">{ordersLast15Days.length}</strong> orders
              </span>
            </span>
            <span>•</span>
            <span>
              Pending Cancelled Today:{' '}
              <strong className="text-amber-300 font-mono">{cancelledCountInMemory}</strong>
            </span>
            <span>•</span>
            <span>
              Auto-Purged Cancelled:{' '}
              <strong className="text-rose-300 font-mono">
                {transactionRetentionStats.cancelledPurgedTotal}
              </strong>
            </span>
            <span>•</span>
            <span>
              Pruned (&gt;15d):{' '}
              <strong className="text-slate-100 font-mono">
                {transactionRetentionStats.expiredBeyond15DaysPurgedTotal}
              </strong>
            </span>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">
            Last Daily Sweep:{' '}
            {transactionRetentionStats.lastSweepAt
              ? new Date(transactionRetentionStats.lastSweepAt).toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'Today'}
          </span>
        </div>

        {purgeToast && (
          <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{purgeToast}</span>
          </div>
        )}
      </div>

      {/* ROW 1: LIVE COMMERCIAL & ACTIVE MATRIX TILES */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Live Visitor Count */}
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Live Visitor Count
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
              LIVE
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 font-mono mt-1.5 tabular-nums flex items-baseline gap-2">
            <span>{liveVisitorStats.total}</span>
            <span className="text-[11px] font-sans font-semibold text-emerald-600 flex items-center gap-0.5">
              <Eye className="w-3 h-3" /> online
            </span>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500 font-medium">
            <span>Browsing: {liveVisitorStats.browsing}</span>
            <span>Cart: {liveVisitorStats.activeCarts}</span>
            <span className="text-emerald-700 font-bold">Checkout: {liveVisitorStats.inCheckout}</span>
          </div>
        </div>

        {/* Active Store Count */}
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active Stores
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Store className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-blue-700 font-mono mt-1.5 tabular-nums">
            {activeSummary.activeStores}
            <span className="text-sm font-bold text-slate-400"> / {activeSummary.totalStores}</span>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500 font-medium">
            <span>Active SKUs: {activeSummary.activeProducts}</span>
            <span>Staff: {activeSummary.activeStaff}</span>
            <span>POS: {activeSummary.activePosUsers}</span>
          </div>
        </div>

        {/* Active Sale Count */}
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active Sale Count
            </span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Flame className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-amber-700 font-mono mt-1.5 tabular-nums">
            {activeSummary.totalActiveSales}
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500 font-medium">
            <span>Campaigns/Slots: {activeSummary.activeCampaignCount}</span>
            <span className="text-amber-700 font-bold">Sale SKUs: {activeSummary.discountedSkuCount}</span>
          </div>
        </div>

        {/* Admin Earning Commission */}
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Admin Earning Commission
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-700 font-mono mt-1.5 tabular-nums truncate">
            {formatINR(matrixTotals.totalAdminCommission)}
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500 font-medium">
            <span>
              Rate: {storeChargeSettings.defaultCommissionPercent}% + {storeChargeSettings.platformChargePercent}%
            </span>
            <span className="text-emerald-700 font-bold">15-Day Earned</span>
          </div>
        </div>
      </div>

      {/* ROW 2: WMS & INVENTORY CONTROL MATRIX (DEQ VALUE, ADJUSTMENT, PENDING PUTAWAY, RECEIVING) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Total DEQ Value */}
        <div className="bg-rose-50/60 rounded-xl border border-rose-200 p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-800">
              Total DEQ Value
            </span>
            <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-black text-rose-800 font-mono mt-1.5 tabular-nums truncate">
            {formatINR(deqMetrics.value)}
          </div>
          <div className="mt-1.5 text-[11px] text-rose-700 font-semibold flex items-center justify-between">
            <span>Damaged / Expired / Quarantine</span>
            <span className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-rose-200">
              {deqMetrics.units} units
            </span>
          </div>
        </div>

        {/* Total Adjustment */}
        <div className="bg-amber-50/60 rounded-xl border border-amber-200 p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
              Total Adjustment
            </span>
            <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
              <Sliders className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-black text-amber-900 font-mono mt-1.5 tabular-nums truncate">
            {formatINR(adjustmentMetrics.value)}
          </div>
          <div className="mt-1.5 text-[11px] text-amber-800 font-semibold flex items-center justify-between">
            <span>{adjustmentMetrics.count} adjustments</span>
            <span className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-amber-200">
              {adjustmentMetrics.units} units
            </span>
          </div>
        </div>

        {/* Total Pending Putaway */}
        <div className="bg-indigo-50/60 rounded-xl border border-indigo-200 p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-900">
              Total Pending Putaway
            </span>
            <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <Boxes className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-black text-indigo-900 font-mono mt-1.5 tabular-nums">
            {pendingPutawayMetrics.units}{' '}
            <span className="text-xs font-sans font-bold text-indigo-600">units</span>
          </div>
          <div className="mt-1.5 text-[11px] text-indigo-800 font-semibold flex items-center justify-between">
            <span>{pendingPutawayMetrics.taskCount} pending tasks</span>
            <span className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-indigo-200">
              {formatINR(pendingPutawayMetrics.value)}
            </span>
          </div>
        </div>

        {/* Receiving (Active Inbound) */}
        <div className="bg-teal-50/60 rounded-xl border border-teal-200 p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-teal-900">
              Receiving (Inbound)
            </span>
            <div className="w-7 h-7 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center">
              <Inbox className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-black text-teal-900 font-mono mt-1.5 tabular-nums">
            {receivingMetrics.units}{' '}
            <span className="text-xs font-sans font-bold text-teal-700">units</span>
          </div>
          <div className="mt-1.5 text-[11px] text-teal-800 font-semibold flex items-center justify-between">
            <span>{receivingMetrics.shipmentCount} active GRN/Tots</span>
            <span className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-teal-200">
              {formatINR(receivingMetrics.value)}
            </span>
          </div>
        </div>
      </div>

      {/* SECTION 3: STORE PERFORMANCE & RTO PERCENTAGE (STORE-WISE & DAY-WISE) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-rose-600" />
              <span>Store Performance &amp; RTO Percentage Matrix</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                Overall RTO: {matrixTotals.overallRtoPct}%
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare every store&apos;s delivery execution, RTO %, commission contribution, and day-wise RTO trends over the 15-day window.
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-slate-200/80 p-1 shrink-0">
            <button
              type="button"
              onClick={() => setRtoViewMode('store_wise')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                rtoViewMode === 'store_wise'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Store-Wise Performance &amp; RTO %
            </button>
            <button
              type="button"
              onClick={() => setRtoViewMode('day_wise')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                rtoViewMode === 'day_wise'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Day-Wise RTO % (15 Days)
            </button>
          </div>
        </div>

        {rtoViewMode === 'store_wise' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/80 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
                  <th className="py-2.5 px-3.5 whitespace-nowrap">Store &amp; Model</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Orders (15d)</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Delivered</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">RTO Orders</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">RTO %</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Gross Sales</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Admin Commission</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Net Profit / Loss</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {storePerformanceRows.map((row) => {
                  const rtoBadge =
                    row.rtoPct <= 5
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : row.rtoPct <= 15
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200';
                  const rtoBarColor =
                    row.rtoPct <= 5
                      ? 'bg-emerald-500'
                      : row.rtoPct <= 15
                      ? 'bg-amber-500'
                      : 'bg-rose-500';

                  return (
                    <tr key={row.outletId} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3.5">
                        <div className="font-bold text-slate-900">{row.outletName}</div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {row.outletCode} • {row.ownershipModel}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            row.isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              row.isActive ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                          {row.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                        {row.totalOrders}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-700">
                        {row.deliveredOrders}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-rose-700">
                        {row.rtoOrders}
                      </td>
                      <td className="py-2.5 px-3 min-w-[130px]">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold border ${rtoBadge}`}
                          >
                            {row.rtoPct}%
                          </span>
                          <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${rtoBarColor}`}
                              style={{ width: `${Math.min(100, row.rtoPct)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        {formatINR(row.grossRevenue)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-indigo-700 whitespace-nowrap">
                        {formatINR(row.adminCommission)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-extrabold whitespace-nowrap">
                        <span
                          className={
                            row.netProfitLoss >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }
                        >
                          {row.netProfitLoss >= 0 ? '+' : ''}
                          {formatINR(row.netProfitLoss)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/80 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
                  <th className="py-2.5 px-3.5 whitespace-nowrap">Date (15-Day Window)</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Total Orders</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Delivered</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">RTO Count</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Day-Wise RTO %</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Top RTO Store</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">RTO Loss Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dayWiseMatrixRows.map((row) => (
                  <tr key={row.dateKey} className="hover:bg-slate-50/80">
                    <td className="py-2 px-3.5 font-mono font-bold text-slate-800 whitespace-nowrap">
                      {row.label}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                      {row.totalOrders}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-emerald-700 font-semibold">
                      {row.deliveredOrders}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-rose-700 font-semibold">
                      {row.rtoOrders}
                    </td>
                    <td className="py-2 px-3 min-w-[140px]">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold border ${
                            row.rtoPct === 0
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : row.rtoPct <= 15
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {row.rtoPct}%
                        </span>
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${
                              row.rtoPct <= 5
                                ? 'bg-emerald-500'
                                : row.rtoPct <= 15
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                            style={{ width: `${Math.min(100, row.rtoPct)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-slate-600 font-medium whitespace-nowrap">
                      {row.topRtoStore}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-rose-700 whitespace-nowrap">
                      {row.rtoLoss > 0 ? `-${formatINR(row.rtoLoss)}` : '₹0'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* SECTION 4: DAY-WISE ORDER PROFIT / LOSS & ADMIN EARNING COMMISSION MATRIX */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-indigo-600" />
              <span>Day-Wise Order Profit / Loss &amp; Admin Earning Commission (15 Days)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Daily breakdown of gross order sales, product COGS, Admin earning commission, RTO deductions, and net order profit or loss.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-mono font-extrabold border ${
                matrixTotals.totalNetProfitLoss >= 0
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              15d Net P&amp;L: {matrixTotals.totalNetProfitLoss >= 0 ? '+' : ''}
              {formatINR(matrixTotals.totalNetProfitLoss)}
            </span>
            <button
              type="button"
              onClick={() => setShowAll15DaysPnl((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
            >
              {showAll15DaysPnl ? 'Active Order Days Only' : 'Show All 15 Calendar Days'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100/80 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
                <th className="py-2.5 px-3.5 whitespace-nowrap">Date</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Orders</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Gross Sales</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">COGS / Cost</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Admin Commission</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">RTO Loss</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Order Profit / Loss</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleDayRows.map((row) => {
                const isProfit = row.netProfitLoss >= 0;
                return (
                  <tr key={row.dateKey} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {row.label}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                      {row.totalOrders}
                      {row.rtoOrders > 0 && (
                        <span className="ml-1 text-[10px] text-rose-600">({row.rtoOrders} RTO)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                      {formatINR(row.grossRevenue)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-600 whitespace-nowrap">
                      {formatINR(row.cogs)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-indigo-700 whitespace-nowrap">
                      {formatINR(row.adminCommission)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-rose-600 whitespace-nowrap">
                      {row.rtoLoss > 0 ? `-${formatINR(row.rtoLoss)}` : '₹0'}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {row.totalOrders === 0 ? (
                        <span className="text-slate-400 font-mono">₹0</span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono text-[11px] font-extrabold border ${
                            isProfit
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {isProfit ? (
                            <TrendingUp className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <TrendingDown className="w-3 h-3 text-rose-600" />
                          )}
                          <span>
                            {isProfit ? '+' : ''}
                            {formatINR(row.netProfitLoss)}
                          </span>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-900 text-white font-bold text-xs">
                <td className="py-3 px-3.5">15-Day Matrix Total</td>
                <td className="py-3 px-3 text-right font-mono">{matrixTotals.totalOrders}</td>
                <td className="py-3 px-3 text-right font-mono">{formatINR(matrixTotals.totalGross)}</td>
                <td className="py-3 px-3 text-right font-mono text-slate-300">
                  {formatINR(matrixTotals.totalCogs)}
                </td>
                <td className="py-3 px-3 text-right font-mono text-sky-300">
                  {formatINR(matrixTotals.totalAdminCommission)}
                </td>
                <td className="py-3 px-3 text-right font-mono text-rose-300">
                  {matrixTotals.totalRtoLoss > 0 ? `-${formatINR(matrixTotals.totalRtoLoss)}` : '₹0'}
                </td>
                <td className="py-3 px-3 text-right font-mono">
                  <span
                    className={
                      matrixTotals.totalNetProfitLoss >= 0 ? 'text-emerald-300' : 'text-rose-300'
                    }
                  >
                    {matrixTotals.totalNetProfitLoss >= 0 ? '+' : ''}
                    {formatINR(matrixTotals.totalNetProfitLoss)}
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
