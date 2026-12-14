// ============================================================================
// MODULE 11: BRANDED PDF & MULTI-SHEET XLSX DOCUMENT GENERATOR
// Generates all 10 requested documents (6 PDFs + 4 XLSX workbooks)
// Enforces role-based redaction of internal company margins on franchisee copies
// ============================================================================

import ExcelJS from 'exceljs';
import type {
  DarkStorePlan,
  ExpansionReportType,
} from '../types/darkStoreExpansion.ts';
import {
  FIXED_ASSET_CATEGORIES,
  WORKFLOW_STAGES,
} from '../types/darkStoreExpansion.ts';
import {
  calculateMasterPlan,
  compareBusinessModelsForPlan,
} from '../utils/darkStoreMath.ts';
import { BrandedPdfBuilder } from './pdfGenerator.ts';

function rs(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A';
  return `Rs.${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getStageLabel(stageId: string): string {
  return WORKFLOW_STAGES.find((s) => s.id === stageId)?.label || stageId;
}

export interface GeneratedExportFile {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}

export async function generateExpansionReport(params: {
  plan: DarkStorePlan;
  reportType: ExpansionReportType;
  preparedBy: string;
  includeInternalFinancials: boolean;
}): Promise<GeneratedExportFile> {
  const { plan, reportType, preparedBy, includeInternalFinancials } = params;
  const calc = calculateMasterPlan(plan);
  const comparisons = compareBusinessModelsForPlan(plan);
  const generatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  const stageLabel = getStageLabel(plan.workflowStage);
  const safeCode = (plan.planningId || 'DSP').replace(/[^A-Za-z0-9_-]/g, '');

  const isXlsx = reportType.endsWith('_xlsx');
  if (isXlsx) {
    const buffer = await buildXlsxReport(
      plan,
      calc,
      comparisons,
      reportType,
      preparedBy,
      generatedAt,
      stageLabel,
      includeInternalFinancials
    );
    return {
      fileName: `${safeCode}_v${plan.versionNumber}_${reportType.replace('_xlsx', '')}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer,
    };
  }

  const buffer = buildPdfReport(
    plan,
    calc,
    comparisons,
    reportType,
    preparedBy,
    generatedAt,
    stageLabel,
    includeInternalFinancials
  );
  return {
    fileName: `${safeCode}_v${plan.versionNumber}_${reportType.replace('_pdf', '')}.pdf`,
    mimeType: 'application/pdf',
    buffer,
  };
}

function buildPdfReport(
  plan: DarkStorePlan,
  calc: ReturnType<typeof calculateMasterPlan>,
  comparisons: ReturnType<typeof compareBusinessModelsForPlan>,
  reportType: ExpansionReportType,
  preparedBy: string,
  generatedAt: string,
  stageLabel: string,
  includeInternalFinancials: boolean
): Buffer {
  const titles: Record<string, string> = {
    complete_investment_pdf: 'Complete Dark Store Investment Report',
    franchise_proposal_pdf: 'Franchise Investment & Partnership Proposal',
    area_space_pdf: 'Dark Store Area & Space Planning Sheet',
    fixed_asset_pdf: 'Fixed Asset Requirement & Cost Sheet',
    manpower_plan_pdf: 'Dark Store Manpower & Shift Deployment Plan',
    financial_projection_pdf: 'Financial Forecast, Break-Even & Payback Report',
  };

  const pdf = new BrandedPdfBuilder({
    brandTitle: 'JAVED ELECTRONICS - QUICK COMMERCE EXPANSION',
    reportTitle: titles[reportType] || 'Dark Store Expansion Report',
    planningId: plan.planningId,
    versionNumber: plan.versionNumber,
    approvalStatus: stageLabel,
    preparedBy,
    generatedAt,
    confidentialityNotice:
      reportType === 'franchise_proposal_pdf' || !includeInternalFinancials
        ? 'Javed Electronics Franchise Proposal - Indicative Projection (Internal Margins Redacted)'
        : 'Javed Electronics Internal Confidential - Executive & Finance Expansion Copy',
  });

  // Common Store Profile Header
  pdf.addSectionTitle('1. Proposed Dark Store Overview');
  pdf.addKeyValueGrid(
    [
      { label: 'Proposed Store Name', value: `${plan.proposedStoreName} (${plan.storeCode})` },
      { label: 'Business Ownership Model', value: `${plan.businessModelType}${plan.customModelLabel ? ` - ${plan.customModelLabel}` : ''}` },
      { label: 'Location', value: `${plan.city}, ${plan.district ? `${plan.district}, ` : ''}${plan.state} - ${plan.pincode}` },
      { label: 'Proposed Opening Date', value: plan.proposedOpeningDate || 'TBD' },
      { label: 'Proposed Total / Usable Area', value: `${calc.area.totalProposedSqft} / ${calc.area.usableAreaSqft} sq.ft (${calc.area.usableAreaSqm} sq.m)` },
      { label: 'Operating Schedule & Radius', value: `${plan.operatingHoursOpen} - ${plan.operatingHoursClose} (${plan.numberOfShifts} shifts) | ${plan.deliveryServiceRadiusKm} km` },
      { label: 'Expected Orders (Daily / Monthly)', value: `${plan.expectedDailyOrders} / ${calc.financials.expectedMonthlyOrders} orders` },
      { label: 'Expected AOV / Monthly Sales', value: `${rs(plan.expectedAov)} / ${rs(calc.financials.expectedMonthlySales)}` },
    ],
    2
  );

  // Report-specific sections
  if (reportType === 'area_space_pdf' || reportType === 'complete_investment_pdf') {
    pdf.addSectionTitle('Space & Area Allocation Plan');
    pdf.addKeyValueGrid(
      [
        { label: 'Allocated Usable Area', value: `${calc.area.allocatedAreaSqft} sq.ft (${calc.area.allocatedAreaSqm} sq.m)` },
        { label: 'Utilization / Remaining', value: `${calc.area.utilizationPercent}% (${calc.area.remainingUsableSqft} sq.ft free)` },
        { label: 'Storage / Temperature Controlled', value: `${calc.area.breakdownByGroup.storageSqft} / ${calc.area.breakdownByGroup.temperatureControlledSqft} sq.ft` },
        { label: 'Operational / Support', value: `${calc.area.breakdownByGroup.operationalSqft} / ${calc.area.breakdownByGroup.supportSqft} sq.ft` },
      ],
      2
    );
    pdf.addTable(
      [
        { header: 'Area Zone Category', width: 205 },
        { header: 'Group', width: 95 },
        { header: 'Sq.Ft', width: 70, align: 'right' },
        { header: 'Sq.M', width: 65, align: 'right' },
        { header: '% Usable', width: 80, align: 'right' },
      ],
      calc.area.zoneRows.map((z) => [
        z.categoryLabel,
        z.zoneGroup.replace('_', ' '),
        String(z.areaSqft),
        String(z.areaSqm),
        `${z.percentOfUsable}%`,
      ])
    );
  }

  if (reportType === 'fixed_asset_pdf' || reportType === 'complete_investment_pdf') {
    pdf.addSectionTitle('Fixed Asset Requirement & Cost Breakdown (ITC Separated)');
    pdf.addKeyValueGrid(
      [
        { label: 'Total Capitalized Asset Cost', value: rs(calc.fixedAssets.totalCapitalizedCost) },
        { label: 'Recoverable Input GST (ITC)', value: rs(calc.fixedAssets.totalRecoverableGstItc) },
        { label: 'Total Fixed Asset Cash Outflow', value: rs(calc.fixedAssets.totalCashOutflow) },
        { label: 'Company / Franchisee Split', value: `${rs(calc.fixedAssets.companyCashOutflow)} / ${rs(calc.fixedAssets.franchiseeCashOutflow)}` },
      ],
      2
    );
    pdf.addTable(
      [
        { header: 'Asset Name', width: 155 },
        { header: 'Category', width: 85 },
        { header: 'Qty', width: 35, align: 'right' },
        { header: 'Capitalized', width: 85, align: 'right' },
        { header: 'Rec. ITC', width: 70, align: 'right' },
        { header: 'Cash Total', width: 85, align: 'right' },
      ],
      calc.fixedAssets.lines.map((l) => [
        l.assetName,
        FIXED_ASSET_CATEGORIES.find((c) => c.id === l.categoryGroup)?.label || l.categoryGroup,
        String(l.quantity),
        rs(l.capitalizedAssetCost),
        rs(l.recoverableGstItc),
        rs(l.totalCashOutflow),
      ])
    );
  }

  if (reportType === 'manpower_plan_pdf' || reportType === 'complete_investment_pdf') {
    pdf.addSectionTitle('Manpower & Shift Deployment Plan');
    pdf.addKeyValueGrid(
      [
        { label: 'Total Headcount (In-House / Outsourced)', value: `${calc.manpower.totalHeadcount} (${calc.manpower.inHouseHeadcount} / ${calc.manpower.outsourcedHeadcount})` },
        { label: 'Total Monthly Manpower Cost', value: rs(calc.manpower.totalMonthlyManpowerCost) },
        { label: 'Manpower Cost per Order', value: rs(calc.manpower.manpowerCostPerOrder) },
        { label: 'Manpower Cost per Sq.Ft', value: rs(calc.manpower.manpowerCostPerSqft) },
      ],
      2
    );
    pdf.addTable(
      [
        { header: 'Role Title', width: 165 },
        { header: 'Shift HC', width: 55, align: 'right' },
        { header: 'Load HC', width: 55, align: 'right' },
        { header: 'Final HC', width: 55, align: 'right' },
        { header: 'Base+Stat', width: 95, align: 'right' },
        { header: 'Monthly Total', width: 90, align: 'right' },
      ],
      calc.manpower.lines.map((m) => [
        m.roleTitle,
        String(m.shiftBasedHeadcount),
        String(m.workloadBasedHeadcount),
        String(m.effectiveHeadcount),
        rs(m.monthlyBasePayroll + m.monthlyStatutoryCost),
        rs(m.totalMonthlyCost),
      ])
    );
  }

  if (
    reportType === 'complete_investment_pdf' ||
    reportType === 'franchise_proposal_pdf' ||
    reportType === 'financial_projection_pdf'
  ) {
    pdf.addSectionTitle('Total Launch Capital & Funding Summary');
    pdf.addKeyValueGrid(
      [
        { label: 'Fixed Assets Cash Outflow', value: rs(calc.fixedAssets.totalCashOutflow) },
        { label: 'One-Time CAPEX & Deposits (Non-Dup)', value: rs(calc.capex.totalNetOneTimeCashOutflow) },
        { label: 'Opening Inventory Cash Outflow', value: rs(calc.inventory.totalOpeningStockCashOutflow) },
        { label: `Working Capital (${calc.workingCapital.horizonDays}d Recommended)`, value: rs(calc.workingCapital.recommendedWorkingCapital) },
        { label: 'Total Launch Capital Required', value: rs(calc.financials.totalLaunchCapital) },
        { label: 'Company vs. Franchisee Capital', value: `${rs(calc.financials.companyTotalLaunchCapital)} / ${rs(calc.financials.franchiseeTotalLaunchCapital)}` },
        { label: 'Recoverable Input GST (ITC)', value: rs(calc.financials.totalRecoverableGstItc) },
        { label: 'Refundable Security Deposits', value: rs(calc.financials.totalRefundableDeposits) },
      ],
      2
    );

    pdf.addSectionTitle('Financial Forecast (Accounting P&L vs. Cash Flow vs. Payback)');
    const financialRows: string[][] = [
      ['Expected Monthly Sales (Excl. GST)', rs(calc.financials.expectedMonthlySales)],
      ['Gross Margin', `${rs(calc.financials.grossMarginAmount)} (${calc.financials.grossMarginPercent}%)`],
      ['Contribution Margin (After Variable & Royalty)', `${rs(calc.financials.contributionMarginAmount)} (${calc.financials.contributionMarginPercent}%)`],
      ['Total Monthly Fixed Operating Expenses', rs(calc.financials.monthlyFixedOpex.totalFixedOpex)],
      ['Monthly Operating Cash Flow (EBITDA)', rs(calc.financials.monthlyOperatingCashFlow)],
      ['Monthly Asset Depreciation (Non-Cash)', rs(calc.financials.monthlyDepreciation)],
      ['Monthly Accounting Operating Profit (EBIT)', rs(calc.financials.monthlyAccountingOperatingProfit)],
      ['Break-Even Monthly Sales', rs(calc.financials.breakEvenMonthlySales)],
      ['Net Investment Payback (Excl. Deposits & ITC)', calc.financials.paybackMonthsNetCash !== null ? `${calc.financials.paybackMonthsNetCash} months` : 'N/A'],
      ['Gross Investment Payback', calc.financials.paybackMonthsGrossCash !== null ? `${calc.financials.paybackMonthsGrossCash} months` : 'N/A'],
    ];

    if (includeInternalFinancials && reportType !== 'franchise_proposal_pdf') {
      financialRows.push([
        'Internal Company Monthly Profit + Royalty/Fees',
        rs(calc.financials.companyMonthlyProfitShare),
      ]);
    }
    financialRows.push([
      'Franchisee Monthly Profit Share',
      rs(calc.financials.franchiseeMonthlyProfitShare),
    ]);

    pdf.addTable(
      [
        { header: 'Financial Metric', width: 325 },
        { header: 'Projected Value', width: 190, align: 'right' },
      ],
      financialRows
    );

    pdf.addSectionTitle('Business Model Comparison (COCO vs. FOFO vs. FOCO vs. Custom)');
    pdf.addTable(
      [
        { header: 'Model', width: 95 },
        { header: 'Company Cap', width: 95, align: 'right' },
        { header: 'Franchise Cap', width: 95, align: 'right' },
        { header: 'Monthly OCF', width: 85, align: 'right' },
        { header: 'Break-Even', width: 80, align: 'right' },
        { header: 'Payback', width: 65, align: 'right' },
      ],
      comparisons.map((c) => [
        c.modelType,
        rs(c.companyLaunchCapital),
        rs(c.franchiseeLaunchCapital),
        rs(c.monthlyOperatingCashFlow),
        rs(c.breakEvenMonthlySales),
        c.netPaybackMonths !== null ? `${c.netPaybackMonths}m` : 'N/A',
      ])
    );

    pdf.addSectionTitle('Explicit Assumptions & Calculation Audit');
    for (const assumption of calc.financials.explicitAssumptions) {
      pdf.addParagraph(`- ${assumption}`, 8);
    }
    if (reportType === 'financial_projection_pdf' || reportType === 'complete_investment_pdf') {
      pdf.addTable(
        [
          { header: 'Module', width: 85 },
          { header: 'Metric', width: 120 },
          { header: 'Formula', width: 155 },
          { header: 'Audited Result', width: 155 },
        ],
        calc.calculationAudit.map((a) => [a.module, a.metric, a.formula, String(a.result)])
      );
    }
  }

  return pdf.build();
}

async function buildXlsxReport(
  plan: DarkStorePlan,
  calc: ReturnType<typeof calculateMasterPlan>,
  comparisons: ReturnType<typeof compareBusinessModelsForPlan>,
  reportType: ExpansionReportType,
  preparedBy: string,
  generatedAt: string,
  stageLabel: string,
  includeInternalFinancials: boolean
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = preparedBy || 'Javed Electronics';
  wb.created = new Date();

  const styleHeader = (ws: ExcelJS.Worksheet) => {
    const row = ws.getRow(1);
    row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  };

  // Metadata sheet always included
  const metaWs = wb.addWorksheet('Report Metadata');
  metaWs.columns = [
    { header: 'Field', key: 'field', width: 32 },
    { header: 'Value', key: 'value', width: 58 },
  ];
  styleHeader(metaWs);
  metaWs.addRows([
    { field: 'Brand', value: 'Javed Electronics - Quick Commerce' },
    { field: 'Planning ID', value: plan.planningId },
    { field: 'Plan Version', value: `v${plan.versionNumber}` },
    { field: 'Proposed Store Name', value: `${plan.proposedStoreName} (${plan.storeCode})` },
    { field: 'Business Model', value: plan.businessModelType },
    { field: 'Approval Status', value: stageLabel },
    { field: 'Prepared By', value: preparedBy },
    { field: 'Generated Timestamp', value: generatedAt },
    { field: 'Financial Visibility', value: includeInternalFinancials ? 'Internal Full Copy' : 'Redacted Stakeholder Copy' },
  ]);

  if (reportType === 'fixed_assets_xlsx' || reportType === 'complete_financial_model_xlsx') {
    const ws = wb.addWorksheet('Fixed Assets');
    ws.columns = [
      { header: 'Category', key: 'category', width: 26 },
      { header: 'Asset Name', key: 'assetName', width: 30 },
      { header: 'Specification', key: 'spec', width: 24 },
      { header: 'Unit Cost (INR)', key: 'unitCost', width: 16 },
      { header: 'Qty', key: 'qty', width: 8 },
      { header: 'Base Cost', key: 'baseCost', width: 16 },
      { header: 'GST %', key: 'gstPct', width: 10 },
      { header: 'ITC Eligible', key: 'itc', width: 12 },
      { header: 'Recoverable ITC', key: 'recItc', width: 16 },
      { header: 'Ancillary Charges', key: 'ancillary', width: 16 },
      { header: 'Capitalized Cost', key: 'capCost', width: 18 },
      { header: 'Total Cash Outflow', key: 'cash', width: 18 },
      { header: 'Ownership', key: 'owner', width: 14 },
      { header: 'Funding Party', key: 'funding', width: 14 },
      { header: 'Vendor', key: 'vendor', width: 22 },
    ];
    styleHeader(ws);
    plan.fixedAssets.forEach((a, idx) => {
      const l = calc.fixedAssets.lines[idx];
      ws.addRow({
        category: FIXED_ASSET_CATEGORIES.find((c) => c.id === a.categoryGroup)?.label || a.categoryGroup,
        assetName: a.assetName,
        spec: a.specification,
        unitCost: a.unitCost,
        qty: a.quantity,
        baseCost: l?.baseCost ?? 0,
        gstPct: a.gstPercent,
        itc: a.gstInputCreditEligible ? 'YES' : 'NO',
        recItc: l?.recoverableGstItc ?? 0,
        ancillary: l?.ancillaryCharges ?? 0,
        capCost: l?.capitalizedAssetCost ?? 0,
        cash: l?.totalCashOutflow ?? 0,
        owner: a.ownershipParty,
        funding: a.fundingParty,
        vendor: a.vendorName,
      });
    });
  }

  if (reportType === 'opening_inventory_xlsx' || reportType === 'complete_financial_model_xlsx') {
    const ws = wb.addWorksheet('Opening Inventory');
    ws.columns = [
      { header: 'SKU', key: 'sku', width: 18 },
      { header: 'Product Name', key: 'name', width: 32 },
      { header: 'Storage Class', key: 'storageClass', width: 14 },
      { header: 'Demand Source', key: 'source', width: 18 },
      { header: 'Avg Daily Demand', key: 'demand', width: 16 },
      { header: 'Min Stock Units', key: 'minUnits', width: 14 },
      { header: 'Safety Stock Units', key: 'safetyUnits', width: 16 },
      { header: 'Reorder Point', key: 'rop', width: 14 },
      { header: 'Opening Stock Units', key: 'openUnits', width: 18 },
      { header: 'Max Stock Units', key: 'maxUnits', width: 14 },
      { header: 'MOQ', key: 'moq', width: 8 },
      { header: 'Case Pack', key: 'casePack', width: 10 },
      { header: 'Unit Cost', key: 'unitCost', width: 14 },
      { header: 'Opening Base Value', key: 'openVal', width: 18 },
      { header: 'Recoverable ITC', key: 'itc', width: 16 },
      { header: 'Opening Cash Outflow', key: 'cash', width: 20 },
      { header: 'Risk Flags', key: 'risks', width: 24 },
      { header: 'Supplier', key: 'supplier', width: 22 },
    ];
    styleHeader(ws);
    plan.inventoryItems.forEach((item, idx) => {
      const l = calc.inventory.lines[idx];
      ws.addRow({
        sku: item.sku,
        name: item.productName,
        storageClass: item.storageClass,
        source: item.demandSource,
        demand: item.avgDailyDemand,
        minUnits: l?.minimumStockUnits ?? 0,
        safetyUnits: l?.safetyStockUnits ?? 0,
        rop: l?.reorderPointUnits ?? 0,
        openUnits: l?.openingStockUnits ?? 0,
        maxUnits: l?.maximumStockUnits ?? 0,
        moq: item.moq,
        casePack: item.casePackSize,
        unitCost: item.unitCost,
        openVal: l?.openingStockValueBase ?? 0,
        itc: l?.openingStockRecoverableItc ?? 0,
        cash: l?.openingStockCashOutflow ?? 0,
        risks: (l?.riskFlags || []).join(', ') || 'None',
        supplier: item.supplierName,
      });
    });
  }

  if (reportType === 'manpower_sheet_xlsx' || reportType === 'complete_financial_model_xlsx') {
    const ws = wb.addWorksheet('Manpower Plan');
    ws.columns = [
      { header: 'Role Title', key: 'role', width: 30 },
      { header: 'Department', key: 'dept', width: 16 },
      { header: 'Morning', key: 'm', width: 10 },
      { header: 'Afternoon', key: 'a', width: 10 },
      { header: 'Evening', key: 'e', width: 10 },
      { header: 'Night', key: 'n', width: 10 },
      { header: 'Shift HC', key: 'shiftHc', width: 10 },
      { header: 'Workload HC', key: 'loadHc', width: 12 },
      { header: 'Final Headcount', key: 'finalHc', width: 14 },
      { header: 'Outsourced', key: 'outsourced', width: 12 },
      { header: 'Base Payroll', key: 'base', width: 16 },
      { header: 'Statutory', key: 'stat', width: 14 },
      { header: 'OT + Incentives', key: 'otInc', width: 16 },
      { header: 'Agency Fee', key: 'agency', width: 14 },
      { header: 'Total Monthly Cost', key: 'total', width: 18 },
      { header: 'Funding Party', key: 'funding', width: 14 },
    ];
    styleHeader(ws);
    plan.manpowerPlans.forEach((m, idx) => {
      const l = calc.manpower.lines[idx];
      ws.addRow({
        role: m.roleTitle,
        dept: m.department,
        m: m.shiftMorning,
        a: m.shiftAfternoon,
        e: m.shiftEvening,
        n: m.shiftNight,
        shiftHc: l?.shiftBasedHeadcount ?? 0,
        loadHc: l?.workloadBasedHeadcount ?? 0,
        finalHc: l?.effectiveHeadcount ?? 0,
        outsourced: m.isOutsourced ? 'YES' : 'NO',
        base: l?.monthlyBasePayroll ?? 0,
        stat: l?.monthlyStatutoryCost ?? 0,
        otInc: (l?.monthlyOvertimeCost ?? 0) + (l?.monthlyIncentiveCost ?? 0),
        agency: l?.monthlyAgencyFee ?? 0,
        total: l?.totalMonthlyCost ?? 0,
        funding: m.fundingParty,
      });
    });
  }

  if (reportType === 'complete_financial_model_xlsx') {
    const capWs = wb.addWorksheet('CAPEX & Deposits');
    capWs.columns = [
      { header: 'Category', key: 'cat', width: 32 },
      { header: 'Class', key: 'cls', width: 10 },
      { header: 'Refundable', key: 'ref', width: 12 },
      { header: 'Dup Fixed Asset Excluded', key: 'dup', width: 22 },
      { header: 'Base Amount', key: 'base', width: 16 },
      { header: 'Recoverable ITC', key: 'itc', width: 16 },
      { header: 'Net Cash Outflow', key: 'cash', width: 18 },
      { header: 'Funding', key: 'funding', width: 14 },
    ];
    styleHeader(capWs);
    plan.capexItems.forEach((c, idx) => {
      const l = calc.capex.lines[idx];
      capWs.addRow({
        cat: c.categoryLabel,
        cls: c.classification.toUpperCase(),
        ref: c.isRefundable ? 'YES' : 'NO',
        dup: l?.excludedAsDuplicateFixedAsset ? 'EXCLUDED' : 'INCLUDED',
        base: c.baseAmount,
        itc: l?.recoverableGstItc ?? 0,
        cash: l?.totalCashOutflow ?? 0,
        funding: c.fundingParty,
      });
    });

    const finWs = wb.addWorksheet('Financial Model & Compare');
    finWs.columns = [
      { header: 'Model', key: 'model', width: 36 },
      { header: 'Company Launch Capital', key: 'coCap', width: 22 },
      { header: 'Franchisee Launch Capital', key: 'frCap', width: 24 },
      { header: 'Total Launch Capital', key: 'totCap', width: 20 },
      { header: 'Monthly OCF', key: 'ocf', width: 18 },
      { header: 'Break-Even Sales', key: 'be', width: 18 },
      { header: 'Net Payback (Months)', key: 'pb', width: 20 },
      { header: 'Annual Cash ROI %', key: 'roi', width: 18 },
    ];
    styleHeader(finWs);
    comparisons.forEach((c) => {
      finWs.addRow({
        model: c.label,
        coCap: c.companyLaunchCapital,
        frCap: c.franchiseeLaunchCapital,
        totCap: c.totalLaunchCapital,
        ocf: c.monthlyOperatingCashFlow,
        be: c.breakEvenMonthlySales ?? 'N/A',
        pb: c.netPaybackMonths ?? 'N/A',
        roi: c.annualizedCashRoiPercent ?? 'N/A',
      });
    });

    const audWs = wb.addWorksheet('Calculation Audit');
    audWs.columns = [
      { header: 'Module', key: 'module', width: 20 },
      { header: 'Metric', key: 'metric', width: 34 },
      { header: 'Inputs', key: 'inputs', width: 42 },
      { header: 'Formula', key: 'formula', width: 48 },
      { header: 'Calculated Result', key: 'result', width: 48 },
    ];
    styleHeader(audWs);
    calc.calculationAudit.forEach((a) => {
      audWs.addRow({
        module: a.module,
        metric: a.metric,
        inputs: JSON.stringify(a.inputs),
        formula: a.formula,
        result: String(a.result),
      });
    });
  }

  const raw = await wb.xlsx.writeBuffer();
  return Buffer.from(raw);
}
