/**
 * JAVED ELECTRONICS — DARK STORE EXPANSION, INVESTMENT & FRANCHISE PLANNING E2E TEST SUITE
 *
 * Covers all 19 validation scenarios end-to-end against a live isolated Node 22 Express server:
 *  1. Clean empty production initial state (zero hardcoded sample financial plans)
 *  2. Create COCO, FOFO, FOCO, and Custom store plans with auto-generated Planning IDs
 *  3. Bidirectional sq.ft <-> sq.m conversion & zone utilization calculation
 *  4. Area over-allocation hard block (400 error)
 *  5. Reusable configurable space format template save & retrieval
 *  6. Fixed assets with GST % + ITC separation (Capitalized Cost vs. Recoverable ITC vs. Cash Outflow)
 *  7. One-time CAPEX anti-double-counting guard (Fixed Asset overlap = Rs.0) & Refundable Deposit exclusion
 *  8. Minimum / Safety / Reorder Point / MOQ+CasePack Opening / Maximum stock calculations + risk flags
 *  9. Manpower shift weekly-hours + absenteeism + productivity workload + peak multiplier formulas
 * 10. Manpower manual headcount override blocked without reason, allowed with documented reason
 * 11. Working capital 15/30/45/60-day runway strictly excluding opening inventory
 * 12. Accounting P&L vs. Operating Cash Flow vs. Break-Even & Payback separation + Calculation Audit printout
 * 13. Side-by-side COCO / FOFO / FOCO / Custom comparison accuracy
 * 14. Copy section from another plan (fixed assets / inventory)
 * 15. 15-stage workflow transition history, RBAC approval gating & edit/delete lock on approved plans
 * 16. Block unapproved plan from live store conversion (403) + block duplicate live store conversion (409)
 * 17. Convert approved plan to live store + register approved assets into Live Asset Register + mark PO generated
 * 18. Generate & verify all 10 branded reports (6 genuine %PDF-1.4 PDFs + 4 real XLSX ZIP workbooks)
 * 19. RBAC security checks: unauthorized 401/403 + Expansion Viewer internal margin redaction
 *
 * Run:
 *   node scripts/dark-store-expansion-e2e.test.ts
 */

import assert from 'node:assert';
import { spawn, type ChildProcess } from 'node:child_process';
import {
  calculateFixedAssetLine,
  calculateInventoryLine,
  calculateManpowerLine,
  sqftToSqm,
  sqmToSqft,
} from '../src/utils/darkStoreMath.ts';
import type { ExpansionReportType } from '../src/types/darkStoreExpansion.ts';

const TEST_PORT = 3097;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const TEST_ADMIN_PASSCODE = 'DarkStoreExpansionE2E!2026';

async function waitForServer(url: string, timeoutMs = 15000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for server at ${url}`);
}

async function apiJson(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  token?: string
): Promise<{ status: number; data: Record<string, any> }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: Record<string, any> = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

async function issueRbacToken(
  adminToken: string,
  subject: { userId: string; name: string; email: string; role: string; department?: string }
): Promise<string> {
  const res = await apiJson(
    'POST',
    '/api/rbac/session/issue',
    {
      id: subject.userId,
      userId: subject.userId,
      name: subject.name,
      email: subject.email,
      role: subject.role,
      department: subject.department || 'executive',
      isActive: true,
      adminApprovalStatus: 'approved',
    },
    adminToken
  );
  assert.strictEqual(res.status, 200, `Failed to issue RBAC token for ${subject.role}: ${JSON.stringify(res.data)}`);
  return String(res.data.token);
}

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  [FAIL] ${name}`);
    console.error(`         ${err instanceof Error ? err.stack || err.message : String(err)}`);
  }
}

async function main() {
  console.log('\n====================================================================');
  console.log('  JAVED ELECTRONICS — DARK STORE EXPANSION E2E TEST SUITE (19)');
  console.log('====================================================================\n');

  const serverProc: ChildProcess = spawn('node', ['server.ts', '--port', String(TEST_PORT)], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      DARK_STORE_TEST_ISOLATED: '1',
      LEGAL_TEST_ISOLATED: '1',
      COMPLIANCE_TEST_ISOLATED: '1',
      DEVICE_TEST_ISOLATED: '1',
      WHATSAPP_TEST_ISOLATED: '1',
      ADMIN_API_PASSCODE: TEST_ADMIN_PASSCODE,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderrBuf = '';
  serverProc.stderr?.on('data', (chunk) => {
    stderrBuf += chunk.toString();
  });

  try {
    await waitForServer(BASE_URL);

    // Unlock Super Admin token
    const unlockRes = await apiJson('POST', '/api/admin/auth/login', {
      passcode: TEST_ADMIN_PASSCODE,
      name: 'Super Admin Expansion Auditor',
    });
    assert.strictEqual(unlockRes.status, 200, `Admin login failed: ${JSON.stringify(unlockRes.data)} ${stderrBuf}`);
    const superToken = String(unlockRes.data.token);

    const viewerToken = await issueRbacToken(superToken, {
      userId: 'usr_exp_viewer',
      name: 'Expansion Viewer',
      email: 'viewer@javedelectronics.in',
      role: 'expansion_viewer',
      department: 'executive',
    });

    const assetMgrToken = await issueRbacToken(superToken, {
      userId: 'usr_asset_mgr',
      name: 'Asset Manager',
      email: 'assets@javedelectronics.in',
      role: 'asset_manager',
      department: 'operations',
    });

    let fofoPlanId = '';
    let cocoPlanId = '';

    // 1. Clean empty production initial state
    await runTest('1. Initial state has zero hardcoded sample financial plans', async () => {
      const res = await apiJson('GET', '/api/admin/expansion/plans', undefined, superToken);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.data.items.length, 0);
      assert.strictEqual(res.data.kpis.totalPlans, 0);
    });

    // 2. Create COCO, FOFO, FOCO, and Custom store plans
    await runTest('2. Create COCO, FOFO, FOCO & Custom store plans with auto-generated Planning IDs', async () => {
      const models = [
        {
          proposedStoreName: 'Javed Dark Store — Thane West',
          city: 'Thane',
          state: 'Maharashtra',
          pincode: '400601',
          proposedTotalAreaSqft: 2400,
          proposedUsableAreaSqft: 2000,
          expectedDailyOrders: 200,
          expectedMonthlyOrders: 6000,
          expectedAov: 500,
          expectedMonthlySales: 3000000,
          operatingDaysPerWeek: 7,
          numberOfShifts: 2,
          businessModelType: 'FOFO',
          responsibilityMatrix: {
            royaltyPercentOnSales: 3,
            platformTechFeePercent: 2,
            monthlyFixedPlatformFee: 15000,
            franchiseFeeOneTime: 300000,
            refundableSecurityDeposit: 200000,
            profitSharingCompanyPercent: 0,
            profitSharingFranchiseePercent: 100,
          },
        },
        {
          proposedStoreName: 'Javed Dark Store — Andheri East',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400069',
          proposedTotalAreaSqft: 3000,
          proposedUsableAreaSqft: 2600,
          expectedDailyOrders: 300,
          expectedMonthlyOrders: 9000,
          expectedAov: 550,
          expectedMonthlySales: 4950000,
          businessModelType: 'COCO',
        },
        {
          proposedStoreName: 'Javed Dark Store — Pune Baner',
          city: 'Pune',
          state: 'Maharashtra',
          pincode: '411045',
          proposedTotalAreaSqft: 2200,
          proposedUsableAreaSqft: 1900,
          expectedDailyOrders: 180,
          expectedMonthlyOrders: 5400,
          expectedAov: 500,
          expectedMonthlySales: 2700000,
          businessModelType: 'FOCO',
        },
        {
          proposedStoreName: 'Javed Dark Store — Nashik JV',
          city: 'Nashik',
          state: 'Maharashtra',
          pincode: '422005',
          proposedTotalAreaSqft: 1800,
          proposedUsableAreaSqft: 1500,
          expectedDailyOrders: 120,
          expectedMonthlyOrders: 3600,
          expectedAov: 480,
          expectedMonthlySales: 1728000,
          businessModelType: 'CUSTOM',
          customModelLabel: 'COFO 60/40 Hybrid',
        },
      ];

      const ids = new Set<string>();
      for (const m of models) {
        const res = await apiJson('POST', '/api/admin/expansion/plans', m, superToken);
        assert.strictEqual(res.status, 201, `Create failed: ${JSON.stringify(res.data)}`);
        assert.match(res.data.plan.planningId, /^DSP-\d{4}-\d{4}$/);
        ids.add(res.data.plan.planningId);
        if (m.businessModelType === 'FOFO') fofoPlanId = res.data.plan.id;
        if (m.businessModelType === 'COCO') cocoPlanId = res.data.plan.id;
      }
      assert.strictEqual(ids.size, 4, 'All 4 plans must have unique auto-generated Planning IDs');
    });

    // 3. Area conversion & zone utilization
    await runTest('3. Bidirectional sq.ft <-> sq.m conversion & valid zone allocation', async () => {
      const sqm = sqftToSqm(2000);
      assert.ok(Math.abs(sqm - 185.8063) < 0.01);
      const backSqft = sqmToSqft(sqm);
      assert.ok(Math.abs(backSqft - 2000) < 0.05);

      const res = await apiJson(
        'PUT',
        `/api/admin/expansion/plans/${fofoPlanId}`,
        {
          areaAllocations: [
            {
              id: 'z1',
              categoryCode: 'ambient_racking',
              categoryLabel: 'Ambient Racking',
              zoneGroup: 'storage',
              lengthFt: 40,
              widthFt: 25,
              areaSqft: 1000,
              areaSqm: sqftToSqm(1000),
              capacityNotes: '24 racks',
              relatedAssetIds: [],
              notes: '',
            },
            {
              id: 'z2',
              categoryCode: 'packing_station_area',
              categoryLabel: 'Packing & Dispatch',
              zoneGroup: 'operational',
              lengthFt: 30,
              widthFt: 20,
              areaSqft: 600,
              areaSqm: sqftToSqm(600),
              capacityNotes: '6 benches',
              relatedAssetIds: [],
              notes: '',
            },
            {
              id: 'z3',
              categoryCode: 'chilled_storage',
              categoryLabel: 'Chilled Zone',
              zoneGroup: 'temperature_controlled',
              lengthFt: 20,
              widthFt: 10,
              areaSqft: 200,
              areaSqm: sqftToSqm(200),
              capacityNotes: '4 coolers',
              relatedAssetIds: [],
              notes: '',
            },
          ],
        },
        superToken
      );
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.data.calculation.area.allocatedAreaSqft, 1800);
      assert.strictEqual(res.data.calculation.area.remainingUsableSqft, 200);
      assert.strictEqual(res.data.calculation.area.utilizationPercent, 90);
    });

    // 4. Area over-allocation blocked
    await runTest('4. Area over-allocation is blocked server-side with 400 error', async () => {
      const res = await apiJson(
        'PUT',
        `/api/admin/expansion/plans/${fofoPlanId}`,
        {
          areaAllocations: [
            {
              id: 'z_over',
              categoryCode: 'ambient_racking',
              categoryLabel: 'Oversized Zone',
              zoneGroup: 'storage',
              lengthFt: 50,
              widthFt: 50,
              areaSqft: 2500,
              areaSqm: sqftToSqm(2500),
              capacityNotes: '',
              relatedAssetIds: [],
              notes: '',
            },
          ],
        },
        superToken
      );
      assert.strictEqual(res.status, 400);
      assert.match(String(res.data.error), /over-allocation blocked/i);
    });

    // 5. Save & list reusable space template
    await runTest('5. Save and retrieve reusable configurable area format template', async () => {
      const saveRes = await apiJson(
        'POST',
        '/api/admin/expansion/area-templates',
        {
          name: '2000 SqFt Electronics Dark Store Standard',
          description: 'Reusable benchmark',
          storeCategory: 'electronics_superstore',
          recommendedUsableSqft: 2000,
          zones: [
            { categoryCode: 'ambient_racking', categoryLabel: 'Ambient Racking', zoneGroup: 'storage', percentOfUsable: 50, capacityNotes: '' },
            { categoryCode: 'packing_station_area', categoryLabel: 'Packing', zoneGroup: 'operational', percentOfUsable: 30, capacityNotes: '' },
          ],
        },
        superToken
      );
      assert.strictEqual(saveRes.status, 201);
      const listRes = await apiJson('GET', '/api/admin/expansion/area-templates', undefined, superToken);
      assert.strictEqual(listRes.status, 200);
      assert.strictEqual(listRes.data.templates.length, 1);
    });

    // 6. Fixed assets with GST % + ITC separation
    await runTest('6. Fixed asset calculation separates Recoverable GST (ITC) from Capitalized Cost', async () => {
      const lineCheck = calculateFixedAssetLine({
        id: 'fa_test',
        categoryGroup: 'storage_infrastructure',
        assetName: 'Slotted Racks',
        specification: '6ft',
        unitCost: 10000,
        quantity: 10,
        gstPercent: 18,
        gstInputCreditEligible: true,
        transportCost: 5000,
        installationCost: 5000,
        otherCharges: 0,
        ownershipParty: 'franchisee',
        fundingParty: 'franchisee',
        companyFundingPercent: 0,
        vendorName: 'RackTech',
        usefulLifeMonths: 60,
        notes: '',
      });
      // Base 100,000 + Ancillary 10,000 = Capitalized 110,000; ITC 18,000; Total Cash = 128,000
      assert.strictEqual(lineCheck.capitalizedAssetCost, 110000);
      assert.strictEqual(lineCheck.recoverableGstItc, 18000);
      assert.strictEqual(lineCheck.totalCashOutflow, 128000);
      assert.strictEqual(lineCheck.monthlyDepreciation, 1833.33);

      const res = await apiJson(
        'PUT',
        `/api/admin/expansion/plans/${fofoPlanId}`,
        {
          fixedAssets: [
            {
              id: 'fa1',
              categoryGroup: 'storage_infrastructure',
              assetName: 'Heavy Slotted Racks',
              specification: '6ft 5-tier',
              unitCost: 10000,
              quantity: 20,
              gstPercent: 18,
              gstInputCreditEligible: true,
              transportCost: 5000,
              installationCost: 5000,
              otherCharges: 0,
              ownershipParty: 'franchisee',
              fundingParty: 'franchisee',
              companyFundingPercent: 0,
              vendorName: 'RackTech India',
              usefulLifeMonths: 60,
              notes: '',
            },
            {
              id: 'fa2',
              categoryGroup: 'it_technology',
              assetName: 'WMS Terminals & Thermal Printers',
              specification: '4-station bundle',
              unitCost: 25000,
              quantity: 4,
              gstPercent: 18,
              gstInputCreditEligible: true,
              transportCost: 2000,
              installationCost: 3000,
              otherCharges: 0,
              ownershipParty: 'franchisee',
              fundingParty: 'franchisee',
              companyFundingPercent: 0,
              vendorName: 'TechPos Systems',
              usefulLifeMonths: 36,
              notes: '',
            },
          ],
        },
        superToken
      );
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.data.calculation.fixedAssets.totalBaseCost, 300000);
      assert.strictEqual(res.data.calculation.fixedAssets.totalRecoverableGstItc, 54000);
      assert.strictEqual(res.data.calculation.fixedAssets.totalCapitalizedCost, 315000);
      assert.strictEqual(res.data.calculation.fixedAssets.totalCashOutflow, 369000);
    });

    // 7. CAPEX anti-double-counting & refundable deposit separation
    await runTest('7. One-time CAPEX anti-double-counting guard & refundable deposit exclusion', async () => {
      const res = await apiJson(
        'PUT',
        `/api/admin/expansion/plans/${fofoPlanId}`,
        {
          capexItems: [
            {
              id: 'cap1',
              categoryCode: 'property_security_deposit',
              categoryLabel: 'Property Lease Security Deposit',
              description: '6 months deposit',
              classification: 'capex',
              isRefundable: true,
              includedInFixedAssets: false,
              baseAmount: 250000,
              gstPercent: 0,
              gstInputCreditEligible: false,
              fundingParty: 'franchisee',
              companyFundingPercent: 0,
              vendorName: 'Landlord Trust',
              notes: '',
            },
            {
              id: 'cap2',
              categoryCode: 'exterior_branding_signage',
              categoryLabel: 'Store Signage & Civil',
              description: 'LED glow board',
              classification: 'capex',
              isRefundable: false,
              includedInFixedAssets: false,
              baseAmount: 100000,
              gstPercent: 18,
              gstInputCreditEligible: true,
              fundingParty: 'franchisee',
              companyFundingPercent: 0,
              vendorName: 'SignCraft',
              notes: '',
            },
            {
              id: 'cap_dup',
              categoryCode: 'civil_structural_mod',
              categoryLabel: 'Duplicate Racking Line (Overlap Guard)',
              description: 'Already counted in fixed assets',
              classification: 'capex',
              isRefundable: false,
              includedInFixedAssets: true,
              baseAmount: 200000,
              gstPercent: 18,
              gstInputCreditEligible: true,
              fundingParty: 'franchisee',
              companyFundingPercent: 0,
              vendorName: 'RackTech India',
              notes: '',
            },
          ],
          vendorPayments: [
            {
              id: 'vp1',
              capexItemId: 'cap2',
              vendorName: 'SignCraft',
              milestoneLabel: '50% Advance',
              advanceAmount: 59000,
              balanceAmount: 59000,
              dueDate: '2026-12-25',
              paymentStatus: 'advance_paid',
              proofReference: 'UTR20261210001',
              notes: '',
            },
          ],
        },
        superToken
      );
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.data.calculation.capex.excludedDuplicateCount, 1);
      assert.strictEqual(res.data.calculation.capex.refundableDepositsTotal, 250000);
      assert.strictEqual(res.data.calculation.capex.totalRecoverableGstItc, 18000);
      // 250,000 deposit + 118,000 signage = 368,000 (duplicate 236,000 excluded!)
      assert.strictEqual(res.data.calculation.capex.totalNetOneTimeCashOutflow, 368000);
    });

    // 8. Inventory Min/Safety/ROP/Opening/Max + MOQ & Case-Pack + Risk flags
    await runTest('8. Opening Inventory calculates Min/Safety/ROP/Opening/Max independently with MOQ/CasePack & risk flags', async () => {
      const invLine = calculateInventoryLine({
        id: 'i_unit',
        sku: 'SKU-CHG-20W',
        productName: '20W GaN Charger',
        category: 'Accessories',
        demandSource: 'historical_store',
        avgDailyDemand: 10,
        leadTimeDays: 5,
        minStockDays: 4, // LT (5) > minDays (4) -> lead_time_risk
        safetyStockDays: 3,
        openingStockDays: 10, // raw = 100, MOQ 105 -> casePack 12 -> ceil(105/12)*12 = 108
        maxStockDays: 10, // max = 100 -> opening 108 > 100 -> overstock_risk
        moq: 105,
        casePackSize: 12,
        storageClass: 'ambient',
        unitCost: 500,
        sellingPrice: 899,
        gstPercent: 18,
        gstInputCreditEligible: true,
        fundingParty: 'franchisee',
        companyFundingPercent: 0,
        supplierName: 'PowerDist',
      });
      assert.strictEqual(invLine.minimumStockUnits, 40);
      assert.strictEqual(invLine.safetyStockUnits, 30);
      assert.strictEqual(invLine.reorderPointUnits, 80); // 10*5 + 30
      assert.strictEqual(invLine.openingStockUnits, 108);
      assert.strictEqual(invLine.maximumStockUnits, 100);
      assert.ok(invLine.riskFlags.includes('overstock_risk'));
      assert.ok(invLine.riskFlags.includes('lead_time_risk'));

      const res = await apiJson(
        'PUT',
        `/api/admin/expansion/plans/${fofoPlanId}`,
        {
          inventoryItems: [
            {
              id: 'inv1',
              sku: 'JE-AUDIO-01',
              productName: 'TWS Earbuds Pro',
              category: 'Audio',
              demandSource: 'comparable_store',
              avgDailyDemand: 10,
              leadTimeDays: 4,
              minStockDays: 7,
              safetyStockDays: 3,
              openingStockDays: 15,
              maxStockDays: 30,
              moq: 50,
              casePackSize: 10,
              storageClass: 'high_value',
              unitCost: 1000,
              sellingPrice: 1699,
              gstPercent: 18,
              gstInputCreditEligible: true,
              fundingParty: 'franchisee',
              companyFundingPercent: 0,
              supplierName: 'AudioCorp',
            },
          ],
        },
        superToken
      );
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.data.calculation.inventory.totalOpeningStockUnits, 150);
      assert.strictEqual(res.data.calculation.inventory.totalOpeningStockValueBase, 150000);
      assert.strictEqual(res.data.calculation.inventory.totalOpeningStockRecoverableItc, 27000);
      assert.strictEqual(res.data.calculation.inventory.totalOpeningStockCashOutflow, 177000);
    });

    // 9. Manpower shift & workload formulas
    await runTest('9. Manpower shift weekly-hours + absenteeism & workload productivity formulas', async () => {
      const mCheck = calculateManpowerLine(
        {
          id: 'mp_unit',
          roleCode: 'order_picker',
          roleTitle: 'Order Picker',
          department: 'Fulfillment',
          shiftMorning: 2,
          shiftAfternoon: 2,
          shiftEvening: 0,
          shiftNight: 0,
          shiftDurationHours: 8,
          weeklyHoursPerStaff: 48,
          absenteeismPercent: 10,
          sizingMode: 'max_of_both',
          ordersPerStaffPerShift: 50,
          peakHourMultiplier: 1.2,
          manualOverrideHeadcount: null,
          overrideReason: '',
          monthlyBaseSalary: 15000,
          statutoryPercent: 12,
          monthlyOvertimeBudget: 2000,
          monthlyIncentiveBudget: 1000,
          isOutsourced: false,
          outsourcedAgencyFeePercent: 0,
          fundingParty: 'franchisee',
          companyFundingPercent: 0,
        },
        { operatingDaysPerWeek: 7, expectedDailyOrders: 200, activeShiftsCount: 2 }
      );
      // Shift weekly hrs = 4 * 8 * 7 = 224 -> ceil((224/48)*1.1) = ceil(5.133) = 6
      // Workload = ceil(((200*1.2)/(50*2))*1.1) = ceil(2.4*1.1) = ceil(2.64) = 3
      assert.strictEqual(mCheck.shiftBasedHeadcount, 6);
      assert.strictEqual(mCheck.workloadBasedHeadcount, 3);
      assert.strictEqual(mCheck.effectiveHeadcount, 6);
      assert.strictEqual(mCheck.monthlyBasePayroll, 90000);
      assert.strictEqual(mCheck.monthlyStatutoryCost, 10800);
      assert.strictEqual(mCheck.totalMonthlyCost, 103800);
    });

    // 10. Manpower manual override blocked without reason, allowed with reason
    await runTest('10. Manpower manual headcount override requires documented reason', async () => {
      const badRes = await apiJson(
        'PUT',
        `/api/admin/expansion/plans/${fofoPlanId}`,
        {
          manpowerPlans: [
            {
              id: 'mp1',
              roleCode: 'order_picker',
              roleTitle: 'Order Picker',
              department: 'Fulfillment',
              shiftMorning: 2,
              shiftAfternoon: 2,
              shiftEvening: 0,
              shiftNight: 0,
              shiftDurationHours: 8,
              weeklyHoursPerStaff: 48,
              absenteeismPercent: 10,
              sizingMode: 'shift_hours',
              ordersPerStaffPerShift: 50,
              peakHourMultiplier: 1.2,
              manualOverrideHeadcount: 5,
              overrideReason: '',
              monthlyBaseSalary: 15000,
              statutoryPercent: 12,
              monthlyOvertimeBudget: 0,
              monthlyIncentiveBudget: 0,
              isOutsourced: false,
              outsourcedAgencyFeePercent: 0,
              fundingParty: 'franchisee',
              companyFundingPercent: 0,
            },
          ],
        },
        superToken
      );
      assert.strictEqual(badRes.status, 400);
      assert.match(String(badRes.data.error), /override reason/i);

      const goodRes = await apiJson(
        'PUT',
        `/api/admin/expansion/plans/${fofoPlanId}`,
        {
          manpowerPlans: [
            {
              id: 'mp1',
              roleCode: 'order_picker',
              roleTitle: 'Order Picker',
              department: 'Fulfillment',
              shiftMorning: 2,
              shiftAfternoon: 2,
              shiftEvening: 0,
              shiftNight: 0,
              shiftDurationHours: 8,
              weeklyHoursPerStaff: 48,
              absenteeismPercent: 10,
              sizingMode: 'shift_hours',
              ordersPerStaffPerShift: 50,
              peakHourMultiplier: 1.2,
              manualOverrideHeadcount: 5,
              overrideReason: 'Cross-trained shift lead covers peak hour buffer during launch quarter.',
              monthlyBaseSalary: 15000,
              statutoryPercent: 12,
              monthlyOvertimeBudget: 2000,
              monthlyIncentiveBudget: 1000,
              isOutsourced: false,
              outsourcedAgencyFeePercent: 0,
              fundingParty: 'franchisee',
              companyFundingPercent: 0,
            },
          ],
        },
        superToken
      );
      assert.strictEqual(goodRes.status, 200);
      assert.strictEqual(goodRes.data.calculation.manpower.totalHeadcount, 5);
      // 5 * 15000 = 75000 + 12% stat (9000) + 2000 OT + 1000 Inc = 87000
      assert.strictEqual(goodRes.data.calculation.manpower.totalMonthlyManpowerCost, 87000);
    });

    // 11 & 12. Working capital + P&L vs OCF vs Payback + Explicit Calculation Audit
    let finalCalc: any = null;
    await runTest('11-12. Working capital (excl. opening stock), Accounting P&L vs OCF vs Payback & Audit', async () => {
      const res = await apiJson(
        'PUT',
        `/api/admin/expansion/plans/${fofoPlanId}`,
        {
          workingCapitalConfig: {
            horizonDays: 30,
            customerReceivableDays: 2,
            supplierCreditDays: 5,
            replenishmentBufferDays: 3,
            emergencyBufferPercent: 10,
            fundingParty: 'franchisee',
            companyFundingPercent: 0,
          },
          operatingAssumptions: {
            grossMarginPercent: 25,
            monthlyRent: 60000,
            monthlyUtilities: 18000,
            monthlyMarketing: 15000,
            monthlyMaintenance: 5000,
            monthlyTechSoftware: 5000,
            monthlyOtherOpex: 5000,
            variableDeliveryCostPerOrder: 25,
            variablePackagingCostPerOrder: 5,
            paymentGatewayFeePercent: 1,
            gstItcMonthlyOffsetLimitPercent: 100,
            rentFundingParty: 'franchisee',
            utilitiesFundingParty: 'franchisee',
            marketingFundingParty: 'franchisee',
            maintenanceFundingParty: 'franchisee',
            techFundingParty: 'franchisee',
            otherOpexFundingParty: 'franchisee',
          },
        },
        superToken
      );
      assert.strictEqual(res.status, 200);
      finalCalc = res.data.calculation;
      const f = finalCalc.financials;
      const w = finalCalc.workingCapital;

      // Net cash conversion days = max(0, 2 + 3 - 5) = 0 -> trade cycle cash = 0
      assert.strictEqual(w.netCashConversionDays, 0);
      // Monthly fixed OpEx = 60k rent + 87k manpower + 18k util + 15k mkt + 5k maint + 5k tech + 5k other + 15k fixed platform = 210,000
      assert.strictEqual(f.monthlyFixedOpex.totalFixedOpex, 210000);
      // 30-day working capital = 210,000 + 10% emergency = 231,000 (strictly excludes 177,000 opening inventory!)
      assert.strictEqual(w.recommendedWorkingCapital, 231000);
      // Verify Accounting Profit !== Operating Cash Flow by exact Monthly Depreciation
      const diff = Math.round((f.monthlyOperatingCashFlow - f.monthlyAccountingOperatingProfit) * 100) / 100;
      assert.strictEqual(diff, f.monthlyDepreciation);
      // Verify Total Launch Capital = 369k assets + 368k capex + 200k matrix deposit + 300k matrix franchise fee + 177k opening stock + 231k WC = 1,645,000
      assert.strictEqual(f.totalLaunchCapital, 1645000);
      // Verify Recoverable ITC = 54k assets + 18k capex + 27k stock = 99,000; Refundable Deposits = 250k + 200k = 450,000
      assert.strictEqual(f.totalRecoverableGstItc, 99000);
      assert.strictEqual(f.totalRefundableDeposits, 450000);
      assert.strictEqual(f.netRecoverableCapitalOutlay, 1645000 - 450000 - 99000);
      assert.ok(f.breakEvenMonthlySales > 0);
      assert.ok(f.paybackMonthsNetCash > 0);
      assert.ok(Array.isArray(finalCalc.calculationAudit) && finalCalc.calculationAudit.length >= 7);
    });

    // 13. Model Comparison
    await runTest('13. Side-by-side COCO / FOFO / FOCO / Custom comparison accuracy', async () => {
      const res = await apiJson('GET', `/api/admin/expansion/plans/${fofoPlanId}`, undefined, superToken);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.data.modelComparison.length, 4);
      const cocoRow = res.data.modelComparison.find((r: any) => r.modelType === 'COCO');
      const fofoRow = res.data.modelComparison.find((r: any) => r.modelType === 'FOFO');
      assert.strictEqual(cocoRow.franchiseeLaunchCapital, 0);
      assert.ok(cocoRow.companyLaunchCapital > 0);
      assert.strictEqual(fofoRow.companyLaunchCapital, 0);
      assert.ok(fofoRow.franchiseeLaunchCapital > 0);
    });

    // 14. Copy section from another plan
    await runTest('14. Copy fixed assets & inventory from FOFO plan into COCO plan', async () => {
      const resAssets = await apiJson(
        'POST',
        `/api/admin/expansion/plans/${cocoPlanId}/copy-section`,
        { sourcePlanId: fofoPlanId, section: 'fixedAssets' },
        superToken
      );
      assert.strictEqual(resAssets.status, 200);
      assert.strictEqual(resAssets.data.copiedCount, 2);

      const resInv = await apiJson(
        'POST',
        `/api/admin/expansion/plans/${cocoPlanId}/copy-section`,
        { sourcePlanId: fofoPlanId, section: 'inventoryItems' },
        superToken
      );
      assert.strictEqual(resInv.status, 200);
      assert.strictEqual(resInv.data.copiedCount, 1);
    });

    // 15 & 16. Workflow, RBAC approval gating, lock & unapproved live-store block
    await runTest('15-16. Unapproved live store conversion blocked (403), RBAC approver enforced, approved plan locked', async () => {
      // Unapproved plan cannot convert to live store
      const earlyConvert = await apiJson(
        'POST',
        `/api/admin/expansion/plans/${fofoPlanId}/convert-to-store`,
        { branchId: 'out_early_1', branchCode: 'DS-EARLY', branchName: 'Early Store' },
        superToken
      );
      assert.strictEqual(earlyConvert.status, 403);

      // Asset Manager (no 'approve' permission) cannot approve
      const nonApprover = await apiJson(
        'POST',
        `/api/admin/expansion/plans/${fofoPlanId}/workflow`,
        { toStage: 'approved', remarks: 'Trying to approve without approval right' },
        assetMgrToken
      );
      assert.strictEqual(nonApprover.status, 403);

      // Super Admin approves
      const approved = await apiJson(
        'POST',
        `/api/admin/expansion/plans/${fofoPlanId}/workflow`,
        { toStage: 'approved', department: 'Executive', remarks: 'Approved for Q1 launch' },
        superToken
      );
      assert.strictEqual(approved.status, 200);
      assert.strictEqual(approved.data.plan.isLocked, true);

      // Locked approved plan blocks direct edits (409) and delete (409)
      const editLocked = await apiJson(
        'PUT',
        `/api/admin/expansion/plans/${fofoPlanId}`,
        { proposedStoreName: 'Tampered After Approval' },
        superToken
      );
      assert.strictEqual(editLocked.status, 409);

      const delLocked = await apiJson('DELETE', `/api/admin/expansion/plans/${fofoPlanId}`, undefined, superToken);
      assert.strictEqual(delLocked.status, 409);
    });

    // 17. Convert approved plan -> live store (no duplicates), convert assets -> register, mark PO generated
    await runTest('17. Convert approved plan to live store, block duplicate conversion, register assets & link PO', async () => {
      const conv = await apiJson(
        'POST',
        `/api/admin/expansion/plans/${fofoPlanId}/convert-to-store`,
        { branchId: 'out_thn_001', branchCode: 'DS-THN-001', branchName: 'Javed Dark Store — Thane West' },
        superToken
      );
      assert.strictEqual(conv.status, 200);
      assert.strictEqual(conv.data.plan.workflowStage, 'live');
      assert.strictEqual(conv.data.plan.convertedBranchId, 'out_thn_001');

      // Duplicate conversion blocked (403/409)
      const dupConv = await apiJson(
        'POST',
        `/api/admin/expansion/plans/${fofoPlanId}/convert-to-store`,
        { branchId: 'out_thn_002', branchCode: 'DS-THN-002', branchName: 'Duplicate Attempt' },
        superToken
      );
      assert.ok(dupConv.status === 403 || dupConv.status === 409);

      // Convert approved fixed assets to Live Asset Register
      const assetReg = await apiJson(
        'POST',
        `/api/admin/expansion/plans/${fofoPlanId}/convert-assets`,
        { branchId: 'out_thn_001', branchName: 'Javed Dark Store — Thane West' },
        superToken
      );
      assert.strictEqual(assetReg.status, 200);
      assert.strictEqual(assetReg.data.createdAssets.length, 2);

      // Mark Initial PO generated
      const poMark = await apiJson(
        'POST',
        `/api/admin/expansion/plans/${fofoPlanId}/mark-po-generated`,
        { poId: 'PO-2026-MH-7701', itemIds: ['inv1'] },
        superToken
      );
      assert.strictEqual(poMark.status, 200);
      assert.strictEqual(poMark.data.plan.inventoryItems[0].poGeneratedId, 'PO-2026-MH-7701');
    });

    // 18. All 10 branded PDF & XLSX reports generate real valid binary files
    await runTest('18. All 10 branded reports generate genuine binary PDF (%PDF-1.4) & XLSX (PK zip) files', async () => {
      const pdfReports: ExpansionReportType[] = [
        'complete_investment_pdf',
        'franchise_proposal_pdf',
        'area_space_pdf',
        'fixed_asset_pdf',
        'manpower_plan_pdf',
        'financial_projection_pdf',
      ];
      for (const rt of pdfReports) {
        const res = await fetch(`${BASE_URL}/api/admin/expansion/plans/${fofoPlanId}/export/${rt}`, {
          headers: { Authorization: `Bearer ${superToken}` },
        });
        assert.strictEqual(res.status, 200, `PDF export ${rt} failed: ${res.status}`);
        assert.match(String(res.headers.get('content-type')), /application\/pdf/);
        const buf = Buffer.from(await res.arrayBuffer());
        assert.strictEqual(buf.subarray(0, 8).toString('ascii'), '%PDF-1.4', `${rt} is not a valid PDF-1.4 file`);
        assert.ok(buf.length > 1000, `${rt} PDF buffer unexpectedly small (${buf.length} bytes)`);
        if (rt === 'franchise_proposal_pdf') {
          assert.strictEqual(res.headers.get('x-export-internal-redacted'), 'true');
        }
      }

      const xlsxReports: ExpansionReportType[] = [
        'fixed_assets_xlsx',
        'opening_inventory_xlsx',
        'manpower_sheet_xlsx',
        'complete_financial_model_xlsx',
      ];
      for (const rt of xlsxReports) {
        const res = await fetch(`${BASE_URL}/api/admin/expansion/plans/${fofoPlanId}/export/${rt}`, {
          headers: { Authorization: `Bearer ${superToken}` },
        });
        assert.strictEqual(res.status, 200, `XLSX export ${rt} failed: ${res.status}`);
        assert.match(String(res.headers.get('content-type')), /spreadsheetml/);
        const buf = Buffer.from(await res.arrayBuffer());
        assert.strictEqual(buf.subarray(0, 2).toString('ascii'), 'PK', `${rt} is not a valid ZIP/XLSX binary`);
        assert.ok(buf.length > 2000, `${rt} XLSX buffer unexpectedly small (${buf.length} bytes)`);
      }
    });

    // 19. RBAC security: unauthenticated 401, viewer cannot edit/create (403) & internal margins redacted
    await runTest('19. RBAC enforces 401 unauthenticated, 403 viewer write block, and internal margin redaction', async () => {
      const unauth = await apiJson('GET', '/api/admin/expansion/plans');
      assert.strictEqual(unauth.status, 401);

      const viewerRead = await apiJson('GET', `/api/admin/expansion/plans/${fofoPlanId}`, undefined, viewerToken);
      assert.strictEqual(viewerRead.status, 200);
      assert.strictEqual(viewerRead.data.internalFinancialsRedacted, true);
      assert.strictEqual(viewerRead.data.calculation.financials.companyMonthlyProfitShare, 0);

      const viewerCreate = await apiJson(
        'POST',
        '/api/admin/expansion/plans',
        { proposedStoreName: 'Unauthorized Store', city: 'X', state: 'Y', pincode: '400001', proposedTotalAreaSqft: 1000 },
        viewerToken
      );
      assert.strictEqual(viewerCreate.status, 403);
    });

    // Print explicit Calculation Audit Summary
    if (finalCalc && Array.isArray(finalCalc.calculationAudit)) {
      console.log('\n---------------- EXPLICIT CALCULATION AUDIT ----------------');
      for (const row of finalCalc.calculationAudit) {
        console.log(`  [${row.module}] ${row.metric}`);
        console.log(`     Inputs : ${JSON.stringify(row.inputs)}`);
        console.log(`     Formula: ${row.formula}`);
        console.log(`     Output : ${row.result}`);
      }
      console.log('------------------------------------------------------------');
    }

    console.log(`\nSUMMARY: ${passed} passed, ${failed} failed\n`);
    if (failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    serverProc.kill('SIGTERM');
  }
}

void main();
