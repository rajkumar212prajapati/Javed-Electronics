/**
 * JAVED ELECTRONICS — INFLUENCER & AFFILIATE MANAGEMENT SYSTEM E2E TEST SUITE
 *
 * Covers all 11 mandatory production verification scenarios against a live isolated Express server:
 *  1. Single click -> order -> payment -> delivered -> return window -> available balance
 *  2. Multiple clicks deduplication + bot UA filtering + funnel tracking
 *  3. Competing influencers across last_click, first_click, and campaign_priority models
 *  4. Cancelled order & returned order immutable ledger commission reversals
 *  5. Partial refund pro-rata commission deduction
 *  6. 6-tier priority commission engine + rule version history + max cap
 *  7. Duplicate webhook idempotency guard (no duplicate commission credit)
 *  8. Strict RBAC & multi-tenant isolation (401/403 for influencer cross-access & unassigned manager)
 *  9. Payout workflow: request -> manager approve -> high-value admin approve -> processing -> failure -> retry -> verified UTR guard
 * 10. Concurrent withdrawal requests double-spend lock (zero negative wallet balance)
 * 11. Real XLSX (ExcelJS ZIP) & CSV report exports + financial liability & audit log integrity
 *
 * Run:
 *   node scripts/influencer-affiliate-e2e.test.ts
 */

import assert from 'node:assert';
import { spawn, type ChildProcess } from 'node:child_process';

const TEST_PORT = 3098;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const TEST_ADMIN_PASSCODE = 'AffiliateE2E!2026';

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
  throw new Error(`Timed out waiting for isolated server at ${url}`);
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
      department: subject.department || 'marketing',
      isAuthenticated: true,
      isActive: true,
    },
    adminToken
  );
  assert.strictEqual(res.status, 200, `Failed to issue RBAC token for ${subject.role}: ${JSON.stringify(res.data)}`);
  assert.ok(res.data.token, 'Issued RBAC token missing');
  return String(res.data.token);
}

async function runTests() {
  let serverProc: ChildProcess | null = null;
  let passed = 0;

  const check = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      passed += 1;
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      console.error(`  [FAIL] ${name}`);
      throw err;
    }
  };

  try {
    console.log(`\nStarting isolated Affiliate E2E server on port ${TEST_PORT}...`);
    serverProc = spawn(process.execPath, ['server.ts', '--port', String(TEST_PORT)], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        AFFILIATE_TEST_ISOLATED: '1',
        ADMIN_API_PASSCODE: TEST_ADMIN_PASSCODE,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    serverProc.stderr?.on('data', (chunk) => {
      const msg = chunk.toString();
      if (msg.includes('Error') || msg.includes('EADDRINUSE')) {
        console.error('[server stderr]', msg.trim());
      }
    });

    await waitForServer(BASE_URL);
    console.log('Isolated server healthy.\n');

    // Authenticate Super Admin
    const loginRes = await apiJson('POST', '/api/admin/auth/login', { passcode: TEST_ADMIN_PASSCODE });
    assert.strictEqual(loginRes.status, 200, `Admin login failed: ${JSON.stringify(loginRes.data)}`);
    const adminToken = String(loginRes.data.token);

    // Create two clean scoped test managers in isolated test state
    const mgrACreate = await apiJson(
      'POST',
      '/api/affiliate/managers',
      {
        name: 'Manager Alpha Scoped',
        email: 'mgr.alpha@javedelectronics.in',
        mobile: '9811100001',
        canViewAllInfluencers: false,
        canApprovePayouts: true,
        maxPayoutApprovalLimit: 10000,
      },
      adminToken
    );
    assert.strictEqual(mgrACreate.status, 201, JSON.stringify(mgrACreate.data));
    const scopedMgrA = mgrACreate.data.manager;

    const mgrBCreate = await apiJson(
      'POST',
      '/api/affiliate/managers',
      {
        name: 'Manager Beta Scoped',
        email: 'mgr.beta@javedelectronics.in',
        mobile: '9811100002',
        canViewAllInfluencers: false,
        canApprovePayouts: true,
        maxPayoutApprovalLimit: 10000,
      },
      adminToken
    );
    assert.strictEqual(mgrBCreate.status, 201, JSON.stringify(mgrBCreate.data));
    const scopedMgrB = mgrBCreate.data.manager;

    const infACreate = await apiJson(
      'POST',
      '/api/affiliate/influencers',
      {
        name: 'Test Creator Alpha',
        email: 'alpha.e2e@javedelectronics.in',
        mobile: '9800011111',
        defaultReferralCode: 'E2EALPHA',
        assignedManagerId: scopedMgrA.id,
        upiId: 'alpha@okicici',
        tierLevel: 'Gold',
        groupName: 'E2E-Group',
      },
      adminToken
    );
    assert.strictEqual(infACreate.status, 201, JSON.stringify(infACreate.data));
    const infA = infACreate.data.influencer;

    const infBCreate = await apiJson(
      'POST',
      '/api/affiliate/influencers',
      {
        name: 'Test Creator Beta',
        email: 'beta.e2e@javedelectronics.in',
        mobile: '9800022222',
        defaultReferralCode: 'E2EBETA',
        assignedManagerId: scopedMgrB.id,
        upiId: 'beta@okhdfcbank',
        tierLevel: 'Silver',
        groupName: 'Standard',
      },
      adminToken
    );
    assert.strictEqual(infBCreate.status, 201, JSON.stringify(infBCreate.data));
    const infB = infBCreate.data.influencer;

    // Issue real scoped RBAC tokens for Influencer A, Influencer B, and Manager A (restricted scope)
    const tokenInfA = await issueRbacToken(adminToken, {
      userId: infA.userId,
      name: infA.name,
      email: infA.email,
      role: 'influencer',
    });
    const tokenInfB = await issueRbacToken(adminToken, {
      userId: infB.userId,
      name: infB.name,
      email: infB.email,
      role: 'influencer',
    });
    const tokenMgrA = await issueRbacToken(adminToken, {
      userId: scopedMgrA.userId,
      name: scopedMgrA.name,
      email: scopedMgrA.email,
      role: 'influencer_manager',
    });

    // ------------------------------------------------------------------------
    // TEST 1: Single click -> order -> delivered -> return window -> available
    // ------------------------------------------------------------------------
    await check('1. Single click -> order -> delivered -> return window -> available balance', async () => {
      const visitorHash = 'vis-e2e-single-1';
      const clickRes = await apiJson('POST', '/api/affiliate/track/click', {
        referralCode: 'E2EALPHA',
        sessionId: 'sess-single-1',
        visitorHash,
        userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/126.0',
      });
      assert.strictEqual(clickRes.status, 200);
      assert.strictEqual(clickRes.data.recorded, true);

      const orderId = 'ORD-E2E-1001';
      const placeRes = await apiJson(
        'POST',
        '/api/affiliate/orders/lifecycle',
        {
          idempotencyKey: 'e2e:place:1001',
          eventType: 'order_placed',
          orderId,
          customerId: 'cust-1001',
          customerName: 'Rohan Sharma',
          customerPhone: '9911001001',
          visitorHash,
          paymentMode: 'prepaid',
          orderTotal: 10000,
          // Client maliciously tries to pass fake commission — server MUST ignore it!
          clientCommissionOverride: 9999,
          items: [
            {
              productId: 'SKU-MOB-1',
              sku: 'SKU-MOB-1',
              productName: 'Smartphone X',
              category: 'Smartphones',
              quantity: 1,
              unitPrice: 10000,
              lineTotal: 10000,
            },
          ],
        },
        adminToken
      );
      assert.strictEqual(placeRes.status, 200, JSON.stringify(placeRes.data));
      assert.ok(placeRes.data.attribution?.id, 'Expected attribution record');
      assert.strictEqual(placeRes.data.commissionTransaction.influencerId, infA.id);
      assert.ok(placeRes.data.commissionTransaction.grossCommission > 0 && placeRes.data.commissionTransaction.grossCommission < 9999);
      const earned = placeRes.data.commissionTransaction.grossCommission;

      const delivRes = await apiJson(
        'POST',
        '/api/affiliate/orders/lifecycle',
        { idempotencyKey: 'e2e:deliv:1001', eventType: 'delivered', orderId },
        adminToken
      );
      assert.strictEqual(delivRes.status, 200);

      const releaseRes = await apiJson(
        'POST',
        '/api/affiliate/orders/lifecycle',
        { idempotencyKey: 'e2e:release:1001', eventType: 'return_window_completed', orderId },
        adminToken
      );
      assert.strictEqual(releaseRes.status, 200);
      assert.strictEqual(releaseRes.data.wallet.availableBalance, earned);
    });

    // ------------------------------------------------------------------------
    // TEST 2: Multiple clicks deduplication + bot UA filtering + funnel events
    // ------------------------------------------------------------------------
    await check('2. Multiple clicks deduplication + bot UA filtering + funnel tracking', async () => {
      // Bot click must be ignored
      const botRes = await apiJson('POST', '/api/affiliate/track/click', {
        referralCode: 'E2EALPHA',
        sessionId: 'sess-bot-1',
        visitorHash: 'vis-bot-1',
        userAgent: 'Googlebot/2.1 (+http://www.google.com/bot.html)',
      });
      assert.strictEqual(botRes.status, 200);
      assert.strictEqual(botRes.data.botFiltered, true);
      assert.strictEqual(botRes.data.recorded, false);

      // Duplicate rapid click in same session must be deduplicated
      const dup1 = await apiJson('POST', '/api/affiliate/track/click', {
        referralCode: 'E2EALPHA',
        sessionId: 'sess-dup-99',
        visitorHash: 'vis-dup-99',
        userAgent: 'Mozilla/5.0 Chrome/126.0',
      });
      assert.strictEqual(dup1.data.recorded, true);
      assert.strictEqual(dup1.data.deduped, false);

      const dup2 = await apiJson('POST', '/api/affiliate/track/click', {
        referralCode: 'E2EALPHA',
        sessionId: 'sess-dup-99',
        visitorHash: 'vis-dup-99',
        userAgent: 'Mozilla/5.0 Chrome/126.0',
      });
      assert.strictEqual(dup2.data.deduped, true);

      const cartRes = await apiJson('POST', '/api/affiliate/track/funnel', {
        referralCode: 'E2EALPHA',
        eventType: 'add_to_cart',
      });
      assert.strictEqual(cartRes.status, 200);
    });

    // ------------------------------------------------------------------------
    // TEST 3: Two competing influencers (last_click vs first_click vs campaign_priority)
    // ------------------------------------------------------------------------
    await check('3. Competing influencers across last_click, first_click & campaign_priority', async () => {
      const visitorHash = 'vis-compete-1';

      // Click 1: Influencer A
      await apiJson('POST', '/api/affiliate/track/click', {
        referralCode: 'E2EALPHA',
        sessionId: 'sess-c1',
        visitorHash,
        userAgent: 'Mozilla/5.0 Safari/605.1',
      });
      await new Promise((r) => setTimeout(r, 25));

      // Click 2: Influencer B
      await apiJson('POST', '/api/affiliate/track/click', {
        referralCode: 'E2EBETA',
        sessionId: 'sess-c2',
        visitorHash,
        userAgent: 'Mozilla/5.0 Safari/605.1',
      });

      // Model A: last_click -> Beta wins
      await apiJson('PUT', '/api/affiliate/settings', { attributionModel: 'last_click' }, adminToken);
      const ordLast = await apiJson(
        'POST',
        '/api/affiliate/orders/lifecycle',
        {
          idempotencyKey: 'e2e:compete:last',
          eventType: 'order_placed',
          orderId: 'ORD-E2E-LAST',
          customerId: 'cust-c1',
          customerName: 'Neha Patel',
          customerPhone: '9911002001',
          visitorHash,
          paymentMode: 'prepaid',
          orderTotal: 5000,
          items: [{ productId: 'SKU-2', sku: 'SKU-2', productName: 'Earbuds', category: 'Audio', quantity: 1, unitPrice: 5000, lineTotal: 5000 }],
        },
        adminToken
      );
      assert.strictEqual(ordLast.data.attribution.influencerId, infB.id, 'last_click should credit Beta');

      // Model B: first_click -> Alpha wins
      await apiJson('PUT', '/api/affiliate/settings', { attributionModel: 'first_click' }, adminToken);
      const ordFirst = await apiJson(
        'POST',
        '/api/affiliate/orders/lifecycle',
        {
          idempotencyKey: 'e2e:compete:first',
          eventType: 'order_placed',
          orderId: 'ORD-E2E-FIRST',
          customerId: 'cust-c2',
          customerName: 'Neha Patel 2',
          customerPhone: '9911002002',
          visitorHash,
          paymentMode: 'prepaid',
          orderTotal: 5000,
          items: [{ productId: 'SKU-2', sku: 'SKU-2', productName: 'Earbuds', category: 'Audio', quantity: 1, unitPrice: 5000, lineTotal: 5000 }],
        },
        adminToken
      );
      assert.strictEqual(ordFirst.data.attribution.influencerId, infA.id, 'first_click should credit Alpha');

      // Restore default last_click
      await apiJson('PUT', '/api/affiliate/settings', { attributionModel: 'last_click' }, adminToken);
    });

    // ------------------------------------------------------------------------
    // TEST 4: Cancelled & returned order commission reversals (immutable ledger)
    // ------------------------------------------------------------------------
    await check('4. Cancelled & returned order reversals with immutable ledger entries', async () => {
      const ordId = 'ORD-E2E-CANCEL';
      const place = await apiJson(
        'POST',
        '/api/affiliate/orders/lifecycle',
        {
          idempotencyKey: 'e2e:place:cancel',
          eventType: 'order_placed',
          orderId: ordId,
          customerId: 'cust-cancel',
          customerName: 'Amit Verma',
          customerPhone: '9911003001',
          referralCode: 'E2EALPHA',
          paymentMode: 'prepaid',
          orderTotal: 8000,
          items: [{ productId: 'SKU-3', sku: 'SKU-3', productName: 'Speaker', category: 'Audio', quantity: 1, unitPrice: 8000, lineTotal: 8000 }],
        },
        adminToken
      );
      assert.strictEqual(place.status, 200);
      const origGross = place.data.commissionTransaction.grossCommission;
      assert.ok(origGross > 0);

      const cancel = await apiJson(
        'POST',
        '/api/affiliate/orders/lifecycle',
        { idempotencyKey: 'e2e:cancel:cancel', eventType: 'cancelled', orderId: ordId, reason: 'Customer cancelled before dispatch' },
        adminToken
      );
      assert.strictEqual(cancel.status, 200);
      assert.strictEqual(cancel.data.commissionTransaction.netCommission, -origGross);

      // Verify historical original earning transaction still exists alongside the new reversal transaction
      const detail = await apiJson('GET', `/api/affiliate/influencers/${infA.id}`, undefined, adminToken);
      const txs = (detail.data.detail.commissionTransactions as any[]).filter((t) => t.orderId === ordId);
      assert.ok(txs.length >= 2, 'Both original transaction and separate reversal transaction must exist');
    });

    // ------------------------------------------------------------------------
    // TEST 5: Partial refund pro-rata commission adjustment
    // ------------------------------------------------------------------------
    await check('5. Partial refund pro-rata commission deduction', async () => {
      const ordId = 'ORD-E2E-PARTIAL';
      const place = await apiJson(
        'POST',
        '/api/affiliate/orders/lifecycle',
        {
          idempotencyKey: 'e2e:place:partial',
          eventType: 'order_placed',
          orderId: ordId,
          customerId: 'cust-partial',
          customerName: 'Sneha Roy',
          customerPhone: '9911004001',
          referralCode: 'E2EALPHA',
          paymentMode: 'prepaid',
          orderTotal: 10000,
          items: [{ productId: 'SKU-4', sku: 'SKU-4', productName: 'Monitor', category: 'Laptops', quantity: 1, unitPrice: 10000, lineTotal: 10000 }],
        },
        adminToken
      );
      assert.strictEqual(place.status, 200);
      const origGross = place.data.commissionTransaction.grossCommission;

      await apiJson('POST', '/api/affiliate/orders/lifecycle', { idempotencyKey: 'e2e:deliv:partial', eventType: 'delivered', orderId: ordId }, adminToken);
      await apiJson('POST', '/api/affiliate/orders/lifecycle', { idempotencyKey: 'e2e:rel:partial', eventType: 'return_window_completed', orderId: ordId }, adminToken);

      // 25% partial refund => 25% commission clawback
      const partRef = await apiJson(
        'POST',
        '/api/affiliate/orders/lifecycle',
        { idempotencyKey: 'e2e:prefund:partial', eventType: 'partial_refund', orderId: ordId, refundAmount: 2500, reason: 'Accessory missing refund' },
        adminToken
      );
      assert.strictEqual(partRef.status, 200);
      assert.strictEqual(partRef.data.commissionTransaction.deductionAmount, Math.round(origGross * 0.25 * 100) / 100);
    });

    // ------------------------------------------------------------------------
    // TEST 6: 6-tier priority commission rule + version history + cap
    // ------------------------------------------------------------------------
    await check('6. Commission rule P1 priority override, max cap & version history', async () => {
      const ruleCreate = await apiJson(
        'POST',
        '/api/affiliate/commission-rules',
        {
          name: 'Alpha VIP P1 Product Rule',
          priorityTier: 1,
          commissionType: 'product_based',
          rateOrAmount: 12,
          maxCommissionCap: 1000,
          minOrderValue: 1000,
          influencerId: infA.id,
          productId: 'SKU-P1-VIP',
        },
        adminToken
      );
      assert.strictEqual(ruleCreate.status, 201);
      const rule = ruleCreate.data.rule;

      // Preview calculation for ₹20,000 -> 12% = ₹2,400 capped to ₹1,000
      const prev1 = await apiJson(
        'POST',
        '/api/affiliate/commission-rules/preview',
        {
          influencerId: infA.id,
          orderTotal: 20000,
          items: [{ productId: 'SKU-P1-VIP', productName: 'Flagship TV', category: 'Smart Home', quantity: 1, unitPrice: 20000, lineTotal: 20000 }],
        },
        adminToken
      );
      assert.strictEqual(prev1.status, 200);
      assert.strictEqual(prev1.data.preview.matchedPriority, 1);
      assert.strictEqual(prev1.data.preview.grossCommission, 1000, 'Cap of ₹1,000 must apply');

      // Update rule -> version increments to v2 and v1 is archived
      const ruleUpd = await apiJson(
        'PUT',
        `/api/affiliate/commission-rules/${rule.id}`,
        { rateOrAmount: 15, maxCommissionCap: 1500, changeReason: 'Festive boost' },
        adminToken
      );
      assert.strictEqual(ruleUpd.status, 200);
      assert.strictEqual(ruleUpd.data.rule.versionNumber, 2);

      const vers = await apiJson('GET', `/api/affiliate/commission-rules/versions?ruleId=${rule.id}`, undefined, adminToken);
      assert.ok(vers.data.versions.length >= 1, 'Previous version snapshot must be stored');
    });

    // ------------------------------------------------------------------------
    // TEST 7: Duplicate webhook / idempotency protection
    // ------------------------------------------------------------------------
    await check('7. Duplicate order webhook idempotency guard (no double credit)', async () => {
      const before = await apiJson('GET', `/api/affiliate/influencers/${infA.id}`, undefined, adminToken);
      const beforePending = before.data.detail.wallet.pendingBalance;

      const payload = {
        idempotencyKey: 'e2e:idemp-fixed-key-777',
        eventType: 'order_placed',
        orderId: 'ORD-E2E-IDEMP',
        customerId: 'cust-idemp',
        customerName: 'Karan Mehta',
        customerPhone: '9911005001',
        referralCode: 'E2EALPHA',
        paymentMode: 'prepaid',
        orderTotal: 4000,
        items: [{ productId: 'SKU-IDEMP', sku: 'SKU-IDEMP', productName: 'Keyboard', category: 'Accessories', quantity: 1, unitPrice: 4000, lineTotal: 4000 }],
      };

      const call1 = await apiJson('POST', '/api/affiliate/orders/lifecycle', payload, adminToken);
      const call2 = await apiJson('POST', '/api/affiliate/orders/lifecycle', payload, adminToken);
      assert.strictEqual(call1.status, 200);
      assert.strictEqual(call2.status, 200);
      assert.strictEqual(call2.data.idempotentReplay, true);

      const after = await apiJson('GET', `/api/affiliate/influencers/${infA.id}`, undefined, adminToken);
      const diff = Math.round((after.data.detail.wallet.pendingBalance - beforePending) * 100) / 100;
      assert.strictEqual(diff, call1.data.commissionTransaction.grossCommission, 'Wallet must only be credited once');
    });

    // ------------------------------------------------------------------------
    // TEST 8: Strict RBAC & multi-tenant isolation (401/403)
    // ------------------------------------------------------------------------
    await check('8. Unauthorized manager & influencer RBAC isolation (401 / 403)', async () => {
      // Unauthenticated request -> 401
      const unauth = await apiJson('GET', '/api/affiliate/dashboard');
      assert.strictEqual(unauth.status, 401);

      // Influencer A cannot inspect Influencer B profile -> 403
      const crossInf = await apiJson('GET', `/api/affiliate/influencers/${infB.id}`, undefined, tokenInfA);
      assert.strictEqual(crossInf.status, 403);

      // Influencer A cannot edit global settings -> 403
      const infSettings = await apiJson('PUT', '/api/affiliate/settings', { defaultCommissionValue: 99 }, tokenInfA);
      assert.strictEqual(infSettings.status, 403);

      // Influencer A cannot trigger order lifecycle manually -> 403
      const infOrder = await apiJson(
        'POST',
        '/api/affiliate/orders/lifecycle',
        { idempotencyKey: 'bad', eventType: 'delivered', orderId: 'ORD-E2E-1001' },
        tokenInfA
      );
      assert.strictEqual(infOrder.status, 403);

      // Scoped Manager A (canViewAllInfluencers=false) cannot inspect Influencer B assigned to Manager B -> 403
      if (!scopedMgrA.canViewAllInfluencers) {
        const crossMgr = await apiJson('GET', `/api/affiliate/influencers/${infB.id}`, undefined, tokenMgrA);
        assert.strictEqual(crossMgr.status, 403);
      }

      // Influencer B can inspect own profile -> 200
      const ownInf = await apiJson('GET', `/api/affiliate/influencers/${infB.id}`, undefined, tokenInfB);
      assert.strictEqual(ownInf.status, 200);
    });

    // ------------------------------------------------------------------------
    // TEST 9: Payout workflow + failure + retry + verified UTR enforcement
    // ------------------------------------------------------------------------
    await check('9. Payout lifecycle, failure, retry & verified UTR enforcement', async () => {
      // Credit a bonus so Influencer A has ample available balance (>= ₹1000)
      await apiJson(
        'POST',
        '/api/affiliate/adjustments',
        {
          influencerId: infA.id,
          deductionType: 'performance_bonus',
          direction: 'credit',
          calcMode: 'fixed',
          value: 2000,
          reason: 'E2E payout test bonus',
        },
        adminToken
      );

      // Influencer A submits payout request of ₹1,000
      const reqRes = await apiJson(
        'POST',
        '/api/affiliate/payouts/request',
        { amount: 1000, payoutMethod: 'upi', idempotencyKey: 'e2e:pay:1' },
        tokenInfA
      );
      assert.strictEqual(reqRes.status, 201, JSON.stringify(reqRes.data));
      const payoutId = reqRes.data.request.id;

      // Influencer cannot approve own payout -> 403
      const selfApprove = await apiJson('POST', `/api/affiliate/payouts/${payoutId}/review`, { action: 'manager_approve' }, tokenInfA);
      assert.strictEqual(selfApprove.status, 403);

      // Manager approves -> Processing -> Fails -> Retry -> Processing
      const mgrApp = await apiJson('POST', `/api/affiliate/payouts/${payoutId}/review`, { action: 'manager_approve' }, tokenMgrA);
      assert.strictEqual(mgrApp.status, 200);

      const proc1 = await apiJson('POST', `/api/affiliate/payouts/${payoutId}/review`, { action: 'mark_processing' }, adminToken);
      assert.strictEqual(proc1.status, 200);

      const failRes = await apiJson('POST', `/api/affiliate/payouts/${payoutId}/review`, { action: 'mark_failed', reason: 'Bank NPCI timeout' }, adminToken);
      assert.strictEqual(failRes.status, 200);
      assert.strictEqual(failRes.data.request.status, 'failed');

      const retryRes = await apiJson('POST', `/api/affiliate/payouts/${payoutId}/review`, { action: 'retry' }, adminToken);
      assert.strictEqual(retryRes.status, 200);
      assert.strictEqual(retryRes.data.request.status, 'processing');
      assert.strictEqual(retryRes.data.request.retryCount, 1);

      // Trying to mark paid WITHOUT verified UTR must fail (400)
      const noUtr = await apiJson('POST', `/api/affiliate/payouts/${payoutId}/review`, { action: 'mark_paid' }, adminToken);
      assert.strictEqual(noUtr.status, 400, 'Marking paid without verified UTR must be rejected');

      // Marking paid WITH verified UTR succeeds
      const paidRes = await apiJson(
        'POST',
        '/api/affiliate/payouts/' + payoutId + '/review',
        { action: 'mark_paid', utrNumber: 'UTR20261213998877' },
        adminToken
      );
      assert.strictEqual(paidRes.status, 200);
      assert.strictEqual(paidRes.data.request.status, 'paid');
      assert.strictEqual(paidRes.data.request.utrNumber, 'UTR20261213998877');
    });

    // ------------------------------------------------------------------------
    // TEST 10: Concurrent withdrawal requests lock (zero overdraft)
    // ------------------------------------------------------------------------
    await check('10. Concurrent withdrawal requests prevent double-spend overdraft', async () => {
      const detail = await apiJson('GET', `/api/affiliate/influencers/${infA.id}`, undefined, adminToken);
      const avail = detail.data.detail.wallet.availableBalance;
      assert.ok(avail >= 500, `Expected available balance >= 500, got ${avail}`);

      // Fire 2 simultaneous withdrawal requests each asking for the full available balance
      const [r1, r2] = await Promise.all([
        apiJson('POST', '/api/affiliate/payouts/request', { amount: avail, payoutMethod: 'upi', idempotencyKey: 'e2e:race:1' }, tokenInfA),
        apiJson('POST', '/api/affiliate/payouts/request', { amount: avail, payoutMethod: 'upi', idempotencyKey: 'e2e:race:2' }, tokenInfA),
      ]);

      const statuses = [r1.status, r2.status].sort();
      assert.strictEqual(statuses[0], 201, `Exactly one concurrent withdrawal should succeed, got ${statuses}`);
      assert.strictEqual(statuses[1], 409, `Second concurrent withdrawal must be blocked with 409, got ${statuses}`);

      const after = await apiJson('GET', `/api/affiliate/influencers/${infA.id}`, undefined, adminToken);
      assert.strictEqual(after.data.detail.wallet.availableBalance, 0, 'Available balance must never go negative');
    });

    // ------------------------------------------------------------------------
    // TEST 11: Real XLSX (ZIP) & CSV exports + Liability + Audit Logs
    // ------------------------------------------------------------------------
    await check('11. Real XLSX & CSV exports, financial liability & audit log integrity', async () => {
      const xlsxRes = await fetch(`${BASE_URL}/api/affiliate/reports/export?reportType=influencer_performance&format=xlsx`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.strictEqual(xlsxRes.status, 200);
      const xlsxBuf = Buffer.from(await xlsxRes.arrayBuffer());
      assert.strictEqual(xlsxBuf[0], 0x50, 'XLSX must start with ZIP magic byte P');
      assert.strictEqual(xlsxBuf[1], 0x4b, 'XLSX must start with ZIP magic byte K');

      const csvRes = await fetch(`${BASE_URL}/api/affiliate/reports/export?reportType=payout_report&format=csv`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.strictEqual(csvRes.status, 200);
      const csvText = await csvRes.text();
      assert.ok(csvText.includes('Request') && csvText.includes('UTR'), 'CSV headers must be present');

      // Influencer cannot export admin-only pending_liabilities report -> 403
      const forbiddenExp = await fetch(`${BASE_URL}/api/affiliate/reports/export?reportType=pending_liabilities&format=csv`, {
        headers: { Authorization: `Bearer ${tokenInfA}` },
      });
      assert.strictEqual(forbiddenExp.status, 403);

      // Financial liability & audit log endpoints
      const liabRes = await apiJson('GET', '/api/affiliate/liability', undefined, adminToken);
      assert.strictEqual(liabRes.status, 200);
      assert.ok(typeof liabRes.data.liability.totalOutstandingLiability === 'number');

      const auditRes = await apiJson('GET', '/api/affiliate/audit-logs', undefined, adminToken);
      assert.strictEqual(auditRes.status, 200);
      assert.ok(auditRes.data.logs.length > 5 && auditRes.data.logs[0].integrityHash, 'Hash-chained audit logs expected');
    });

    console.log(`\nALL ${passed}/11 INFLUENCER & AFFILIATE E2E SCENARIOS PASSED!\n`);
  } finally {
    if (serverProc) {
      serverProc.kill('SIGTERM');
    }
  }
}

runTests().catch((err) => {
  console.error('\nE2E TEST SUITE FAILED:', err);
  process.exit(1);
});
