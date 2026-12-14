// ============================================================================
// INFLUENCER & AFFILIATE REPORTS — REAL XLSX (ExcelJS) & CSV EXPORT GENERATOR
// Supports all 10 required business, financial, and compliance reports
// ============================================================================

import ExcelJS from 'exceljs';
import type { AffiliateReportType } from '../types/influencerAffiliate.ts';
import type { AffiliateActor } from './affiliateService.ts';
import { affiliateService } from './affiliateService.ts';
import { round2 } from '../utils/affiliateEngine.ts';

function csvEscape(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export interface GeneratedReportPayload {
  filename: string;
  mimeType: string;
  buffer: Buffer;
  rowCount: number;
}

export async function generateAffiliateReport(params: {
  reportType: AffiliateReportType;
  format: 'xlsx' | 'csv';
  actor: AffiliateActor;
  filters?: {
    datePreset?: string;
    from?: string;
    to?: string;
    influencerId?: string;
    category?: string;
    campaignId?: string;
  };
}): Promise<{ ok: true; data: GeneratedReportPayload } | { ok: false; status: number; error: string }> {
  const { reportType, format, actor, filters = {} } = params;

  if (
    ['pending_liabilities', 'manager_performance'].includes(reportType) &&
    !['super_admin', 'finance_admin', 'finance_manager', 'influencer_manager'].includes(actor.role)
  ) {
    return { ok: false, status: 403, error: 'Unauthorized to export this administrative report.' };
  }

  const analytics = affiliateService.getDashboardAnalytics(actor, filters);
  const influencers = affiliateService.listInfluencers(actor);
  const links = affiliateService.listLinks(actor, filters.influencerId !== 'all' ? filters.influencerId : undefined);
  const campaigns = affiliateService.listCampaigns(actor);
  const managers = affiliateService.listManagers();
  const infById = new Map(influencers.map((i) => [i.id, i]));

  let sheetTitle = 'Affiliate Report';
  let columns: Array<{ header: string; key: string; width: number }> = [];
  let rows: Array<Record<string, unknown>> = [];

  switch (reportType) {
    case 'influencer_performance': {
      sheetTitle = 'Influencer Performance';
      columns = [
        { header: 'Influencer ID', key: 'code', width: 16 },
        { header: 'Name', key: 'name', width: 24 },
        { header: 'Manager', key: 'manager', width: 20 },
        { header: 'Tier', key: 'tier', width: 12 },
        { header: 'Status', key: 'status', width: 14 },
        { header: 'Total Clicks', key: 'clicks', width: 14 },
        { header: 'Total Orders', key: 'orders', width: 14 },
        { header: 'Delivered Orders', key: 'delivered', width: 16 },
        { header: 'Sales Generated (INR)', key: 'revenue', width: 20 },
        { header: 'Gross Commission (INR)', key: 'gross', width: 20 },
        { header: 'Deductions (INR)', key: 'deductions', width: 18 },
        { header: 'Available Balance (INR)', key: 'available', width: 20 },
        { header: 'Total Paid (INR)', key: 'paid', width: 18 },
      ];
      rows = influencers.map((i) => ({
        code: i.influencerCode,
        name: i.name,
        manager: i.assignedManagerName,
        tier: i.tierLevel,
        status: i.status,
        clicks: i.metrics.totalClicks,
        orders: i.metrics.totalOrders,
        delivered: i.metrics.deliveredOrders,
        revenue: i.metrics.revenue,
        gross: i.wallet.totalGrossEarned,
        deductions: i.wallet.totalDeductions,
        available: i.wallet.availableBalance,
        paid: i.wallet.totalPaid,
      }));
      break;
    }

    case 'click_analytics': {
      sheetTitle = 'Click Analytics';
      columns = [
        { header: 'Referral Code', key: 'code', width: 18 },
        { header: 'Influencer', key: 'influencer', width: 22 },
        { header: 'UTM Source', key: 'utmSource', width: 14 },
        { header: 'UTM Medium', key: 'utmMedium', width: 14 },
        { header: 'UTM Campaign', key: 'utmCampaign', width: 18 },
        { header: 'Total Clicks', key: 'totalClicks', width: 14 },
        { header: 'Unique Clicks', key: 'uniqueClicks', width: 14 },
        { header: 'Returning Visitors', key: 'returningVisitors', width: 18 },
        { header: 'Add To Cart', key: 'atc', width: 14 },
        { header: 'Checkouts', key: 'checkouts', width: 14 },
        { header: 'Purchases', key: 'purchases', width: 14 },
        { header: 'Conversion %', key: 'conv', width: 14 },
        { header: 'Revenue (INR)', key: 'revenue', width: 16 },
      ];
      rows = links.map((l) => ({
        code: l.referralCode,
        influencer: infById.get(l.influencerId)?.name || l.influencerId,
        utmSource: l.utmSource,
        utmMedium: l.utmMedium,
        utmCampaign: l.utmCampaign,
        totalClicks: l.totalClicks,
        uniqueClicks: l.uniqueClicks,
        returningVisitors: l.returningVisitors,
        atc: l.addToCartEvents,
        checkouts: l.checkoutEvents,
        purchases: l.completedPurchases,
        conv: l.totalClicks > 0 ? round2((l.completedPurchases / l.totalClicks) * 100) : 0,
        revenue: l.revenueGenerated,
      }));
      break;
    }

    case 'order_attribution': {
      sheetTitle = 'Order Attribution';
      columns = [
        { header: 'Order ID', key: 'orderId', width: 18 },
        { header: 'Influencer', key: 'influencer', width: 22 },
        { header: 'Source', key: 'source', width: 16 },
        { header: 'Model', key: 'model', width: 16 },
        { header: 'Ref / Coupon Code', key: 'code', width: 18 },
        { header: 'Order Total (INR)', key: 'total', width: 16 },
        { header: 'Refunded (INR)', key: 'refunded', width: 16 },
        { header: 'Payment Method', key: 'payMethod', width: 14 },
        { header: 'Payment Status', key: 'payStatus', width: 14 },
        { header: 'Order Status', key: 'orderStatus', width: 16 },
        { header: 'Attributed At', key: 'date', width: 22 },
      ];
      rows = analytics.attributions.map((a) => ({
        orderId: a.orderId,
        influencer: infById.get(a.influencerId)?.name || a.influencerId,
        source: a.attributionSource,
        model: a.attributionModelUsed,
        code: a.referralCodeUsed || a.couponCodeUsed || '',
        total: a.orderTotal,
        refunded: a.refundedAmount,
        payMethod: a.paymentMethod,
        payStatus: a.paymentStatus,
        orderStatus: a.orderStatus,
        date: a.attributedAt,
      }));
      break;
    }

    case 'product_category_sales': {
      sheetTitle = 'Category Sales';
      columns = [
        { header: 'Category', key: 'category', width: 24 },
        { header: 'Attributed Orders', key: 'orders', width: 18 },
        { header: 'Sales Revenue (INR)', key: 'revenue', width: 20 },
        { header: 'Commission (INR)', key: 'commission', width: 18 },
      ];
      rows = analytics.charts.categorySales.map((c) => ({
        category: c.category,
        orders: c.orders,
        revenue: c.revenue,
        commission: c.commission,
      }));
      break;
    }

    case 'commission_statement': {
      sheetTitle = 'Commission Statement';
      columns = [
        { header: 'Transaction ID', key: 'id', width: 20 },
        { header: 'Order ID', key: 'orderId', width: 16 },
        { header: 'Influencer', key: 'influencer', width: 22 },
        { header: 'Type', key: 'kind', width: 18 },
        { header: 'Rule Applied', key: 'rule', width: 28 },
        { header: 'Gross Commission (INR)', key: 'gross', width: 20 },
        { header: 'Deductions (INR)', key: 'deduct', width: 16 },
        { header: 'Net Commission (INR)', key: 'net', width: 18 },
        { header: 'Status', key: 'status', width: 16 },
        { header: 'Created At', key: 'date', width: 22 },
      ];
      rows = analytics.commissionTransactions.map((t) => ({
        id: t.id,
        orderId: t.orderId,
        influencer: infById.get(t.influencerId)?.name || t.influencerId,
        kind: t.transactionKind,
        rule: t.calculationBreakdown.ruleName || '',
        gross: t.grossCommission,
        deduct: t.deductionAmount,
        net: t.netCommission,
        status: t.status,
        date: t.createdAt,
      }));
      break;
    }

    case 'deduction_statement': {
      sheetTitle = 'Deduction Statement';
      columns = [
        { header: 'Ledger Entry ID', key: 'id', width: 20 },
        { header: 'Order ID', key: 'orderId', width: 16 },
        { header: 'Influencer', key: 'influencer', width: 22 },
        { header: 'Deduction / Adjustment Type', key: 'type', width: 24 },
        { header: 'Amount (INR)', key: 'amount', width: 16 },
        { header: 'Reason', key: 'reason', width: 34 },
        { header: 'Created By', key: 'by', width: 18 },
        { header: 'Date', key: 'date', width: 22 },
      ];
      rows = analytics.commissionTransactions
        .filter((t) => t.transactionKind === 'deduction' || t.transactionKind === 'reversal' || t.transactionKind === 'tds_withholding')
        .map((t) => ({
          id: t.id,
          orderId: t.orderId,
          influencer: infById.get(t.influencerId)?.name || t.influencerId,
          type: t.deductionType || t.transactionKind,
          amount: t.deductionAmount,
          reason: t.reason,
          by: t.createdBy,
          date: t.createdAt,
        }));
      break;
    }

    case 'payout_report': {
      sheetTitle = 'Payout Report';
      columns = [
        { header: 'Request #', key: 'reqNum', width: 18 },
        { header: 'Influencer', key: 'influencer', width: 22 },
        { header: 'Method', key: 'method', width: 14 },
        { header: 'Gross Amount (INR)', key: 'gross', width: 18 },
        { header: 'TDS Deducted (INR)', key: 'tds', width: 18 },
        { header: 'Net Payable (INR)', key: 'net', width: 18 },
        { header: 'Status', key: 'status', width: 16 },
        { header: 'UTR Number', key: 'utr', width: 22 },
        { header: 'Requested At', key: 'reqAt', width: 22 },
        { header: 'Paid At', key: 'paidAt', width: 22 },
      ];
      rows = analytics.payoutRequests.map((p) => ({
        reqNum: p.requestNumber,
        influencer: infById.get(p.influencerId)?.name || p.influencerId,
        method: p.payoutMethod,
        gross: p.grossAmount,
        tds: p.tdsDeducted,
        net: p.netPayable,
        status: p.status,
        utr: p.utrNumber || '',
        reqAt: p.requestedAt,
        paidAt: p.paidAt || '',
      }));
      break;
    }

    case 'campaign_roi': {
      sheetTitle = 'Campaign ROI';
      columns = [
        { header: 'Campaign Code', key: 'code', width: 18 },
        { header: 'Campaign Name', key: 'name', width: 28 },
        { header: 'Status', key: 'status', width: 12 },
        { header: 'Budget (INR)', key: 'budget', width: 16 },
        { header: 'Clicks', key: 'clicks', width: 12 },
        { header: 'Orders', key: 'orders', width: 12 },
        { header: 'Sales (INR)', key: 'sales', width: 16 },
        { header: 'Commission Cost (INR)', key: 'commission', width: 20 },
        { header: 'ROI %', key: 'roi', width: 12 },
      ];
      rows = campaigns.map((c) => ({
        code: c.campaignCode,
        name: c.name,
        status: c.status,
        budget: c.budget,
        clicks: c.performance.clicks,
        orders: c.performance.orders,
        sales: c.performance.sales,
        commission: c.performance.commission,
        roi: c.performance.roi,
      }));
      break;
    }

    case 'manager_performance': {
      sheetTitle = 'Manager Performance';
      columns = [
        { header: 'Manager Code', key: 'code', width: 16 },
        { header: 'Name', key: 'name', width: 22 },
        { header: 'Assigned Influencers', key: 'infCount', width: 20 },
        { header: 'Total Orders', key: 'orders', width: 14 },
        { header: 'Attributed Revenue (INR)', key: 'revenue', width: 22 },
        { header: 'Commissions Earned (INR)', key: 'commission', width: 22 },
      ];
      rows = managers.map((m) => {
        const assigned = influencers.filter((i) => i.assignedManagerId === m.id);
        return {
          code: m.managerCode,
          name: m.name,
          infCount: assigned.length,
          orders: assigned.reduce((s, i) => s + i.metrics.totalOrders, 0),
          revenue: round2(assigned.reduce((s, i) => s + i.metrics.revenue, 0)),
          commission: round2(assigned.reduce((s, i) => s + i.wallet.totalGrossEarned, 0)),
        };
      });
      break;
    }

    case 'pending_liabilities': {
      sheetTitle = 'Pending Financial Liabilities';
      columns = [
        { header: 'Influencer Code', key: 'code', width: 16 },
        { header: 'Influencer Name', key: 'name', width: 24 },
        { header: 'Pending Commission (INR)', key: 'pending', width: 22 },
        { header: 'Available Wallet (INR)', key: 'available', width: 22 },
        { header: 'Locked in Payouts (INR)', key: 'locked', width: 22 },
        { header: 'Total Liability (INR)', key: 'total', width: 22 },
        { header: 'Total Paid (INR)', key: 'paid', width: 18 },
      ];
      rows = influencers.map((i) => ({
        code: i.influencerCode,
        name: i.name,
        pending: i.wallet.pendingBalance,
        available: i.wallet.availableBalance,
        locked: i.wallet.lockedForPayout,
        total: round2(i.wallet.pendingBalance + i.wallet.availableBalance + i.wallet.lockedForPayout),
        paid: i.wallet.totalPaid,
      }));
      break;
    }
  }

  const stamp = new Date().toISOString().slice(0, 10);
  if (format === 'csv') {
    const headerLine = columns.map((c) => csvEscape(c.header)).join(',');
    const dataLines = rows.map((row) => columns.map((c) => csvEscape(row[c.key])).join(','));
    const csvContent = [headerLine, ...dataLines].join('\r\n');
    return {
      ok: true,
      data: {
        filename: `javed-affiliate-${reportType}-${stamp}.csv`,
        mimeType: 'text/csv; charset=utf-8',
        buffer: Buffer.from(csvContent, 'utf8'),
        rowCount: rows.length,
      },
    };
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Javed Electronics Affiliate Platform';
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(sheetTitle);
  sheet.columns = columns;

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F7652' },
  };
  for (const row of rows) {
    sheet.addRow(row);
  }
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: Math.max(1, columns.length) },
  };

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return {
    ok: true,
    data: {
      filename: `javed-affiliate-${reportType}-${stamp}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: Buffer.from(arrayBuffer),
      rowCount: rows.length,
    },
  };
}
