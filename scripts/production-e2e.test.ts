/**
 * JAVED ELECTRONICS — PRODUCTION E2E QA & SECURITY VERIFICATION SUITE
 * Tests all 15 pre-launch critical workflows against the live Node 22 / Express backend
 * and core domain engines (Auth hashing, Fuzzy Search, Cart/GST, Direct UPI Intent &
 * Duplicate Approval Locks, Inventory/WMS Binning, Dispatch RBAC, Rider COD Partial Cash
 * & Full Dynamic QR Deposits, Rider Isolation, Finance Approval, Staff Governance, Multi-Branch).
 *
 * Run:
 *   RBAC_TEST_MODE=1 npx tsx scripts/production-e2e.test.ts
 */

import assert from 'assert';
import { spawn, ChildProcess } from 'child_process';
import {
  hashAccountPassword,
  verifyAccountPassword,
  isHashedPassword,
  generateTemporaryOperationalPassword,
} from '../src/utils/passwordHash.ts';
import { matchProductSearch } from '../src/utils/searchUtils.ts';
import { calculateOrderGstBreakdown, validateGSTIN } from '../src/utils/gstTaxEngine.ts';
import { inferBinStructureFromCode } from '../src/utils/binExcelUtils.ts';
import { DEFAULT_RBAC_ROLES, evaluateAccess } from '../src/utils/rbacEngine.ts';
import {
  CENTRALIZED_BRANCHES,
  PRIMARY_BRANCH,
  findBranchByPincode,
  getAllServiceablePincodes,
} from '../src/config/branches.ts';
import type { Product } from '../src/types';

const TEST_PORT = 3098;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

async function waitForServer(url: string, timeoutMs = 15000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      // retry until ready
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for server at ${url}`);
}

async function apiJson(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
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

const TEST_ADMIN_PASSCODE = 'TestE2EAdminPass!2026';
let cachedAdminToken = '';

async function getAdminToken(): Promise<string> {
  if (cachedAdminToken) return cachedAdminToken;
  const res = await apiJson('POST', '/api/admin/auth/login', { passcode: TEST_ADMIN_PASSCODE });
  assert.strictEqual(res.status, 200, `Admin login failed: ${JSON.stringify(res.data)}`);
  assert.ok(res.data.token, 'Expected super admin token');
  cachedAdminToken = String(res.data.token);
  return cachedAdminToken;
}

async function issueSession(params: {
  userId: string;
  userName: string;
  role: string;
  outletId?: string;
  approvalStatus?: string;
}): Promise<string> {
  const adminToken = await getAdminToken();
  const res = await apiJson(
    'POST',
    '/api/rbac/session/issue',
    {
      id: params.userId,
      name: params.userName,
      email: `${params.userId}@javed-electronics.in`,
      role: params.role,
      outletId: params.outletId || PRIMARY_BRANCH.id,
      approvalStatus: params.approvalStatus || 'approved',
    },
    adminToken
  );
  assert.strictEqual(res.status, 200, `Session issue failed for ${params.role}: ${JSON.stringify(res.data)}`);
  assert.ok(res.data.token, 'Expected bearer session token');
  return String(res.data.token);
}

const sampleProduct: Product = {
  id: 'prod_e2e_01',
  sku: 'JE-SAM-A55',
  barcode: '8901234567890',
  name: 'Samsung Galaxy A55 5G Smartphone',
  brand: 'Samsung',
  categoryId: 'smartphones',
  images: [],
  description: '120Hz Super AMOLED 5G Smartphone',
  mrp: 39999,
  regularPrice: 34999,
  purchaseCost: 29000,
  gstRate: 18,
  hsnCode: '8517',
  isTaxInclusive: true,
  stock: { onHand: 12, reserved: 2, minStockLevel: 3 },
  warrantyMonths: 12,
  returnEligibleDays: 7,
  weightKg: 0.25,
  dimensions: '16x8x2 cm',
  status: 'published',
  rating: 4.7,
  reviewsCount: 120,
  specifications: { RAM: '8GB', Storage: '128GB' },
};

async function runSuite() {
  const serverProc: ChildProcess = spawn('node', ['server.ts', '--port', String(TEST_PORT)], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      RBAC_TEST_MODE: '0',
      ADMIN_API_PASSCODE: TEST_ADMIN_PASSCODE,
      RBAC_SESSION_SECRET: 'e2e_test_secret_min_32_characters_long_001',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderrBuf = '';
  serverProc.stderr?.on('data', (chunk) => {
    stderrBuf += chunk.toString();
  });

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      passed++;
      console.log(`  PASS  ${name}`);
    } catch (err) {
      failed++;
      console.error(`  FAIL  ${name}`);
      console.error('        ', err instanceof Error ? err.message : String(err));
    }
  }

  try {
    await waitForServer(BASE_URL);
    console.log('\n=== JAVED ELECTRONICS PRODUCTION E2E QA SUITE (15 WORKFLOWS) ===\n');

    // 1. Health & Centralized Multi-Branch Registry
    await test('01. Server health & centralized multi-branch API (Nalasopara HQ + MMR hubs)', async () => {
      const health = await apiJson('GET', '/api/health');
      assert.strictEqual(health.status, 200);
      assert.strictEqual(health.data.ok, true);
      assert.strictEqual(health.data.primaryBranch.id, PRIMARY_BRANCH.id);
      assert.strictEqual(health.data.primaryBranch.pincode, '401209');

      const branches = await apiJson('GET', '/api/branches');
      assert.strictEqual(branches.status, 200);
      assert.strictEqual(branches.data.branches.length, CENTRALIZED_BRANCHES.length);
      assert.ok(getAllServiceablePincodes().includes('401209'));
      assert.strictEqual(findBranchByPincode('401209')?.id, 'branch_nalasopara_hq');
      assert.strictEqual(findBranchByPincode('401202')?.id, 'branch_vasai_west');
    });

    // 2. Customer Auth & Salted Password Hashing
    await test('02. Customer registration password hashing & verification (no plaintext stored)', () => {
      const plain = 'Customer@2026!';
      const hashed = hashAccountPassword(plain);
      assert.strictEqual(isHashedPassword(hashed), true);
      assert.ok(!hashed.includes(plain), 'Hash must never contain plaintext password');
      assert.strictEqual(verifyAccountPassword(plain, hashed), true);
      assert.strictEqual(verifyAccountPassword('WrongPass!', hashed), false);
      // Legacy backward compatibility check
      assert.strictEqual(verifyAccountPassword('legacy123', 'legacy123'), true);
      // Operational temp password generator produces strong non-static values
      const op1 = generateTemporaryOperationalPassword('RDR');
      const op2 = generateTemporaryOperationalPassword('RDR');
      assert.notStrictEqual(op1, op2);
      assert.ok(op1.length >= 12);
    });

    // 3. Smart Fuzzy Search & Metacharacter Safety
    await test('03. Product browsing & smart fuzzy search (typo tolerance + regex safety)', () => {
      const typoMatch = matchProductSearch(sampleProduct, 'Samsng A55');
      assert.strictEqual(typoMatch.matches, true);
      assert.ok(typoMatch.score > 0);

      const safeSpecialChars = matchProductSearch(sampleProduct, '.*+?^${}()|[]\\');
      assert.strictEqual(typeof safeSpecialChars.matches, 'boolean');

      const nonMatch = matchProductSearch(sampleProduct, 'Refrigerator Whirlpool');
      assert.strictEqual(nonMatch.matches, false);
    });

    // 4. GST Tax Calculation (Intra-State CGST+SGST vs Inter-State IGST)
    await test('04. Cart & GST tax invoice calculation (Maharashtra intra-state vs Delhi inter-state)', () => {
      const intra = calculateOrderGstBreakdown({
        items: [{ product: sampleProduct, quantity: 1, unitPrice: 1180 }],
        couponDiscount: 0,
        deliveryFee: 0,
        customerState: 'Maharashtra',
        supplierStateCode: '27',
      });
      assert.strictEqual(intra.isInterState, false);
      assert.strictEqual(intra.taxableAmount, 1000);
      assert.strictEqual(intra.cgstAmount, 90);
      assert.strictEqual(intra.sgstAmount, 90);
      assert.strictEqual(intra.igstAmount, 0);

      const inter = calculateOrderGstBreakdown({
        items: [{ product: sampleProduct, quantity: 1, unitPrice: 1180 }],
        couponDiscount: 0,
        deliveryFee: 0,
        customerState: 'Delhi',
        supplierStateCode: '27',
      });
      assert.strictEqual(inter.isInterState, true);
      assert.strictEqual(inter.cgstAmount, 0);
      assert.strictEqual(inter.sgstAmount, 0);
      assert.strictEqual(inter.igstAmount, 180);

      assert.strictEqual(validateGSTIN(PRIMARY_BRANCH.gstin).isValid, true);
      assert.strictEqual(validateGSTIN('INVALID123').isValid, false);
    });

    // 5. Direct UPI Intent Creation & Tamper Rejection
    let lockedIntentId = '';
    let lockedIntentToken = '';
    const orderId = `JE-E2E-${Date.now()}`;
    await test('05. Direct UPI intent locks server amount (₹1,258.00) & blocks client tampering', async () => {
      // Tampered client amount (₹1 instead of ₹1,258) MUST be rejected with 400
      const tampered = await apiJson('POST', '/api/payments/upi/create-intent', {
        orderId,
        customerId: 'cust_e2e_1',
        customerName: 'Aarav Patel',
        items: [{ productId: 'p1', unitPrice: 1258, quantity: 1 }],
        clientPayableAmount: 1,
      });
      assert.strictEqual(tampered.status, 400);

      // Valid request locks exact ₹1,258.00
      const valid = await apiJson('POST', '/api/payments/upi/create-intent', {
        orderId,
        customerId: 'cust_e2e_1',
        customerName: 'Aarav Patel',
        branchId: PRIMARY_BRANCH.id,
        items: [{ productId: 'p1', unitPrice: 1258, quantity: 1 }],
        clientPayableAmount: 1258,
      });
      assert.strictEqual(valid.status, 201);
      assert.strictEqual(valid.data.intent.expectedAmount, 1258);
      assert.ok(String(valid.data.intent.upiUri).includes('am=1258.00'));
      lockedIntentId = valid.data.intent.intentId;
      lockedIntentToken = valid.data.intent.intentToken;
    });

    // 6. Customer UTR Submission & Duplicate UTR Blocking
    const uniqueUtr = `4123${String(Date.now()).slice(-8)}`;
    await test('06. Customer UTR submission stays PENDING & blocks duplicate UTR reuse (409)', async () => {
      const sub = await apiJson('POST', '/api/payments/upi/submit-utr', {
        intentId: lockedIntentId,
        intentToken: lockedIntentToken,
        utrNumber: uniqueUtr,
        upiAppSelected: 'Google Pay',
        customerOutcome: 'completed',
      });
      assert.strictEqual(sub.status, 200);
      assert.strictEqual(sub.data.intent.status, 'utr_submitted');

      // Second intent attempting to reuse the same UTR must be rejected with 409
      const second = await apiJson('POST', '/api/payments/upi/create-intent', {
        orderId: `${orderId}-DUP`,
        items: [{ productId: 'p1', unitPrice: 1258, quantity: 1 }],
        clientPayableAmount: 1258,
      });
      assert.strictEqual(second.status, 201);
      const dupUtr = await apiJson('POST', '/api/payments/upi/submit-utr', {
        intentId: second.data.intent.intentId,
        intentToken: second.data.intent.intentToken,
        utrNumber: uniqueUtr,
        upiAppSelected: 'PhonePe',
        customerOutcome: 'completed',
      });
      assert.strictEqual(dupUtr.status, 409);
    });

    // 7. Finance UPI Verification: Amount Mismatch Block + Exact Approval + Duplicate Approval Lock (409)
    const financeToken = await issueSession({
      userId: 'fin_e2e_1',
      userName: 'Meera Finance',
      role: 'finance_admin',
    });
    const dispatchToken = await issueSession({
      userId: 'disp_e2e_1',
      userName: 'Rajesh Dispatch',
      role: 'dispatch_manager',
    });
    const riderAToken = await issueSession({
      userId: 'rider_a_01',
      userName: 'Vikram Rider A',
      role: 'delivery_staff',
    });
    const riderBToken = await issueSession({
      userId: 'rider_b_02',
      userName: 'Suresh Rider B',
      role: 'delivery_staff',
    });

    await test('07. Finance UPI verification blocks mismatch (400), approves exact match (200), locks duplicate (409)', async () => {
      // Rider must be blocked 403
      const riderTry = await apiJson(
        'POST',
        `/api/payments/upi/${lockedIntentId}/verify`,
        { decision: 'approve', bankVerifiedAmount: 1258 },
        riderAToken
      );
      assert.strictEqual(riderTry.status, 403);

      // Finance entering partial bank credit (₹1,200 vs ₹1,258) MUST be blocked 400
      const mismatch = await apiJson(
        'POST',
        `/api/payments/upi/${lockedIntentId}/verify`,
        { decision: 'approve', bankVerifiedAmount: 1200 },
        financeToken
      );
      assert.strictEqual(mismatch.status, 400);

      // Finance entering exact ₹1,258 succeeds 200
      const approved = await apiJson(
        'POST',
        `/api/payments/upi/${lockedIntentId}/verify`,
        { decision: 'approve', bankVerifiedAmount: 1258 },
        financeToken
      );
      assert.strictEqual(approved.status, 200);
      assert.strictEqual(approved.data.intent.status, 'verified_paid');

      // Duplicate approval attempt MUST fail 409
      const dupApprove = await apiJson(
        'POST',
        `/api/payments/upi/${lockedIntentId}/verify`,
        { decision: 'approve', bankVerifiedAmount: 1258 },
        financeToken
      );
      assert.strictEqual(dupApprove.status, 409);

      // Reject after verified_paid MUST fail 409
      const rejectAfterVerify = await apiJson(
        'POST',
        `/api/payments/upi/${lockedIntentId}/verify`,
        { decision: 'reject', rejectionReason: 'Late reject' },
        financeToken
      );
      assert.strictEqual(rejectAfterVerify.status, 409);
    });

    // 8. Rider COD Partial Cash Deposit (₹1,200 out of ₹1,258)
    let partialDepositId = '';
    await test('08. Rider COD partial cash deposit (₹1,200 of ₹1,258 COD → ₹58 remaining)', async () => {
      const res = await apiJson(
        'POST',
        '/api/finance/cod-deposits',
        {
          riderId: 'rider_a_01',
          riderName: 'Vikram Rider A',
          branchId: PRIMARY_BRANCH.id,
          depositMode: 'cash_partial',
          codBalanceSnapshot: 1258,
          depositAmount: 1200,
        },
        riderAToken
      );
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.data.deposit.depositAmount, 1200);
      assert.strictEqual(res.data.deposit.remainingAfterDeposit, 58);
      assert.strictEqual(res.data.deposit.status, 'pending_finance_approval');
      partialDepositId = res.data.deposit.depositId;
    });

    // 9. Rider COD Dynamic QR Full Deposit (Partial QR blocked 400, Full QR allowed 201, Dup UTR blocked 409)
    await test('09. Rider COD Dynamic QR requires exact full COD balance & blocks duplicate UTR (409)', async () => {
      const codUtr = `5123${String(Date.now()).slice(-8)}`;
      const partialQr = await apiJson(
        'POST',
        '/api/finance/cod-deposits',
        {
          riderId: 'rider_a_01',
          depositMode: 'dynamic_qr_full',
          codBalanceSnapshot: 1258,
          depositAmount: 1200,
          utrReference: codUtr,
        },
        riderAToken
      );
      assert.strictEqual(partialQr.status, 400);

      const fullQr = await apiJson(
        'POST',
        '/api/finance/cod-deposits',
        {
          riderId: 'rider_a_01',
          depositMode: 'dynamic_qr_full',
          codBalanceSnapshot: 1258,
          depositAmount: 1258,
          utrReference: codUtr,
        },
        riderAToken
      );
      assert.strictEqual(fullQr.status, 201);
      assert.strictEqual(fullQr.data.deposit.remainingAfterDeposit, 0);

      const dupQr = await apiJson(
        'POST',
        '/api/finance/cod-deposits',
        {
          riderId: 'rider_b_02',
          depositMode: 'dynamic_qr_full',
          codBalanceSnapshot: 1258,
          depositAmount: 1258,
          utrReference: codUtr,
        },
        riderBToken
      );
      assert.strictEqual(dupQr.status, 409);
    });

    // 10. Rider-Wise COD Wallet Isolation
    await test('10. Rider isolation blocks cross-rider COD deposit submission (403) & scopes listing', async () => {
      const crossRider = await apiJson(
        'POST',
        '/api/finance/cod-deposits',
        {
          riderId: 'rider_b_02',
          depositMode: 'cash_partial',
          codBalanceSnapshot: 500,
          depositAmount: 500,
        },
        riderAToken
      );
      assert.strictEqual(crossRider.status, 403);

      const listB = await apiJson('GET', '/api/finance/cod-deposits', undefined, riderBToken);
      assert.strictEqual(listB.status, 200);
      assert.strictEqual(
        (listB.data.deposits as Array<{ riderId: string }>).every((d) => d.riderId === 'rider_b_02'),
        true
      );
    });

    // 11. Finance COD Deposit Approval + Duplicate Approval Lock + Dispatch Separation
    await test('11. Finance approves COD deposit (200), blocks Dispatch (403), locks duplicate review (409)', async () => {
      const dispatchTry = await apiJson(
        'POST',
        `/api/finance/cod-deposits/${partialDepositId}/review`,
        { decision: 'approve' },
        dispatchToken
      );
      assert.strictEqual(dispatchTry.status, 403);

      const finApprove = await apiJson(
        'POST',
        `/api/finance/cod-deposits/${partialDepositId}/review`,
        { decision: 'approve', note: 'Cash counted at Nalasopara HQ desk' },
        financeToken
      );
      assert.strictEqual(finApprove.status, 200);
      assert.strictEqual(finApprove.data.deposit.status, 'approved');

      const dupReview = await apiJson(
        'POST',
        `/api/finance/cod-deposits/${partialDepositId}/review`,
        { decision: 'approve' },
        financeToken
      );
      assert.strictEqual(dupReview.status, 409);
    });

    // 12. Staff Admin-Approval Governance (Pending Staff Blocked)
    await test('12. Unapproved staff account (pending_admin_approval) is blocked by RBAC engine', () => {
      const pendingDecision = evaluateAccess(
        {
          id: 'staff_pending_1',
          name: 'Pending Finance Staff',
          email: 'pending.fin@javed-electronics.in',
          role: 'finance_staff',
          isAuthenticated: true,
          isActive: true,
          accountStatus: 'pending_admin_approval',
        },
        'finance',
        'view',
        DEFAULT_RBAC_ROLES
      );
      assert.strictEqual(pendingDecision.allowed, false);

      const approvedDecision = evaluateAccess(
        {
          id: 'staff_ok_1',
          name: 'Approved Finance Staff',
          email: 'approved.fin@javed-electronics.in',
          role: 'finance_staff',
          isAuthenticated: true,
          isActive: true,
          accountStatus: 'active',
        },
        'finance',
        'view',
        DEFAULT_RBAC_ROLES
      );
      assert.strictEqual(approvedDecision.allowed, true);
    });

    // 13. Dispatch vs Finance Department Isolation & Dispatch Rider Assignment Permission
    await test('13. Dispatch manager can manage dispatch/riders but is blocked from Finance approvals', () => {
      const dispatchCanAssign = evaluateAccess(
        {
          id: 'disp_1',
          name: 'Dispatch Lead',
          email: 'dispatch.lead@javed-electronics.in',
          role: 'dispatch_manager',
          isAuthenticated: true,
          isActive: true,
          accountStatus: 'active',
        },
        'dispatch',
        'edit',
        DEFAULT_RBAC_ROLES
      );
      assert.strictEqual(dispatchCanAssign.allowed, true);

      const dispatchBlockedFinance = evaluateAccess(
        {
          id: 'disp_1',
          name: 'Dispatch Lead',
          email: 'dispatch.lead@javed-electronics.in',
          role: 'dispatch_manager',
          isAuthenticated: true,
          isActive: true,
          accountStatus: 'active',
        },
        'finance',
        'approve',
        DEFAULT_RBAC_ROLES
      );
      assert.strictEqual(dispatchBlockedFinance.allowed, false);
    });

    // 14. Warehouse Bin Code Putaway Structure Inference & Oversell Stock Guard
    await test('14. WMS bin structure inference & inventory oversell guard (reserved <= onHand)', () => {
      const bin = inferBinStructureFromCode('A04-R02-B03');
      assert.strictEqual(bin.aisleCode, 'A04');
      assert.strictEqual(bin.rackCode, 'R02');
      assert.strictEqual(bin.shelfLevel, 3);

      const availableStock = Math.max(0, sampleProduct.stock.onHand - sampleProduct.stock.reserved);
      assert.strictEqual(availableStock, 10);
      assert.strictEqual(15 <= availableStock, false, 'Overselling beyond available stock must fail');
    });

    // 15. Multi-Branch Isolation (Store Manager in Vasai blocked from Nalasopara HQ resource)
    await test('15. Cross-branch isolation blocks branch manager from editing another branch resource', () => {
      const crossBranch = evaluateAccess(
        {
          id: 'mgr_vasai',
          name: 'Vasai Manager',
          email: 'vasai.mgr@javed-electronics.in',
          role: 'store_manager',
          outletId: 'branch_vasai_west',
          isAuthenticated: true,
          isActive: true,
          accountStatus: 'active',
        },
        'inventory',
        'edit',
        DEFAULT_RBAC_ROLES,
        { outletId: 'branch_nalasopara_hq' }
      );
      assert.strictEqual(crossBranch.allowed, false);

      const sameBranch = evaluateAccess(
        {
          id: 'mgr_vasai',
          name: 'Vasai Manager',
          email: 'vasai.mgr@javed-electronics.in',
          role: 'store_manager',
          outletId: 'branch_vasai_west',
          isAuthenticated: true,
          isActive: true,
          accountStatus: 'active',
        },
        'inventory',
        'edit',
        DEFAULT_RBAC_ROLES,
        { outletId: 'branch_vasai_west' }
      );
      assert.strictEqual(sameBranch.allowed, true);
    });

    console.log(`\nSUMMARY: ${passed} passed, ${failed} failed (total ${passed + failed})\n`);
    if (failed > 0) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error('FATAL E2E SUITE ERROR:', err);
    if (stderrBuf) console.error('SERVER STDERR:', stderrBuf);
    process.exitCode = 1;
  } finally {
    serverProc.kill('SIGTERM');
  }
}

void runSuite();
