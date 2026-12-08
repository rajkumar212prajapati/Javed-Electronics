/**
 * Automated End-to-End Direct UPI App Payment & Manual Verification Security Test Suite
 * Run: RBAC_TEST_MODE=1 npx tsx scripts/upi-payment-security.test.ts
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import { isSafeUpiLaunchUri, buildUpiPaymentUri } from '../src/utils/qrcode';

process.env.RBAC_TEST_MODE = '1';
process.env.ADMIN_API_PASSCODE = 'TestSuperAdminPass!2026';
process.env.MERCHANT_UPI_ID = 'javed.merchant@okhdfcbank';
process.env.MERCHANT_UPI_NAME = 'Javed Electronics Official';

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err: any) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err?.message || err}`);
  }
}

async function main() {
  console.log('\n=== 1. UPI URI SCHEME & BUILDER SECURITY TESTS ===');

  await runTest('buildUpiPaymentUri encodes exact amount (am + mam), INR currency, and mode=02', () => {
    const uri = buildUpiPaymentUri({
      upiId: 'javed.merchant@okhdfcbank',
      payeeName: 'Javed Electronics Official',
      amount: 1258,
      transactionRef: 'JE-ORDER-1258',
      note: 'Order JE-1001',
    });
    assert.ok(uri.startsWith('upi://pay?'));
    assert.ok(uri.includes('am=1258.00'));
    assert.ok(uri.includes('mam=1258.00'));
    assert.ok(uri.includes('cu=INR'));
    assert.ok(uri.includes('mode=02'));
    assert.ok(isSafeUpiLaunchUri(uri));
  });

  await runTest('isSafeUpiLaunchUri allows approved UPI schemes and blocks javascript/data/http URLs', () => {
    assert.equal(isSafeUpiLaunchUri('upi://pay?pa=test@upi&am=100.00&cu=INR'), true);
    assert.equal(isSafeUpiLaunchUri('tez://upi/pay?pa=test@upi&am=100.00&cu=INR'), true);
    assert.equal(isSafeUpiLaunchUri('phonepe://pay?pa=test@upi&am=100.00&cu=INR'), true);
    assert.equal(isSafeUpiLaunchUri('paytmmp://pay?pa=test@upi&am=100.00&cu=INR'), true);
    assert.equal(isSafeUpiLaunchUri('bhim://pay?pa=test@upi&am=100.00&cu=INR'), true);
    assert.equal(
      isSafeUpiLaunchUri('intent://pay?pa=test@upi&am=100.00#Intent;scheme=upi;package=com.phonepe.app;end'),
      true
    );
    assert.equal(isSafeUpiLaunchUri('javascript:alert(1)'), false);
    assert.equal(isSafeUpiLaunchUri('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeUpiLaunchUri('https://evil.example/pay'), false);
    assert.equal(isSafeUpiLaunchUri(''), false);
  });

  console.log('\n=== 2. LIVE EXPRESS BACKEND DIRECT UPI INTENT & VERIFICATION TESTS ===');

  const { app } = await import('../server');
  const server: http.Server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  const uniqueSuffix = `${Date.now().toString().slice(-6)}`;
  const orderId1 = `JE-UPI-TEST-${uniqueSuffix}-1`;
  const orderId2 = `JE-UPI-TEST-${uniqueSuffix}-2`;
  const validUtr1 = `4340${uniqueSuffix}89`;

  let intent1: any = null;
  let intent2: any = null;
  let superAdminToken = '';
  let financeToken = '';
  let dispatchToken = '';

  try {
    await runTest('Create backend-locked UPI intent computes exact ₹1,258.00 and uses backend MERCHANT_UPI_ID', async () => {
      const res = await fetch(`${baseUrl}/api/payments/upi/create-intent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: orderId1,
          items: [
            { productId: 'p1', unitPrice: 609, quantity: 2 },
          ],
          deliveryFee: 40,
          couponDiscount: 0,
          bulkDiscount: 0,
          prepaidDiscount: 0,
          codExtraCharge: 0,
          clientPayableAmount: 1258,
          customerName: 'Aarav Sharma',
          customerPhone: '9876543210',
        }),
      });
      assert.equal(res.status, 201);
      const data: any = await res.json();
      assert.equal(data.ok, true);
      assert.equal(data.intent.expectedAmount, 1258);
      assert.equal(data.intent.merchantVpa, 'javed.merchant@okhdfcbank');
      assert.equal(data.intent.merchantName, 'Javed Electronics Official');
      assert.equal(data.intent.status, 'pending');
      assert.ok(data.intent.intentToken);
      assert.ok(data.intent.upiUri.includes('am=1258.00'));
      assert.ok(data.intent.upiUri.includes('mam=1258.00'));
      assert.ok(data.intent.upiUri.includes('cu=INR'));
      assert.ok(isSafeUpiLaunchUri(data.intent.appIntents.genericChooser));
      assert.ok(isSafeUpiLaunchUri(data.intent.appIntents.androidIntentGpay));
      assert.ok(isSafeUpiLaunchUri(data.intent.appIntents.androidIntentPhonepe));
      assert.ok(isSafeUpiLaunchUri(data.intent.appIntents.androidIntentPaytm));
      assert.ok(isSafeUpiLaunchUri(data.intent.appIntents.androidIntentBhim));
      intent1 = data.intent;
    });

    await runTest('Reject tampered clientPayableAmount (e.g. ₹1 instead of ₹1,258) with 400', async () => {
      const res = await fetch(`${baseUrl}/api/payments/upi/create-intent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: `JE-TAMPER-${uniqueSuffix}`,
          items: [{ productId: 'p1', unitPrice: 1258, quantity: 1 }],
          deliveryFee: 0,
          couponDiscount: 0,
          clientPayableAmount: 1,
          customerName: 'Attacker',
          customerPhone: '9999999999',
        }),
      });
      assert.equal(res.status, 400);
      const data: any = await res.json();
      assert.equal(data.ok, false);
      assert.match(data.error, /mismatch/i);
    });

    await runTest('Reject GET /api/payments/upi/intent/:id without valid intentToken or RBAC session (401/403)', async () => {
      const res = await fetch(`${baseUrl}/api/payments/upi/intent/${intent1.intentId}`);
      assert.ok(res.status === 401 || res.status === 403);

      const okRes = await fetch(
        `${baseUrl}/api/payments/upi/intent/${intent1.intentId}?token=${encodeURIComponent(intent1.intentToken)}`
      );
      assert.equal(okRes.status, 200);
    });

    await runTest('Reject dummy/invalid UTR format on /api/payments/upi/submit-utr (400)', async () => {
      const res = await fetch(`${baseUrl}/api/payments/upi/submit-utr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intentId: intent1.intentId,
          intentToken: intent1.intentToken,
          utrNumber: '111111111111',
          customerOutcome: 'completed',
        }),
      });
      assert.equal(res.status, 400);
    });

    await runTest('Customer submitting valid UTR moves intent to utr_submitted (NEVER verified_paid)', async () => {
      const res = await fetch(`${baseUrl}/api/payments/upi/submit-utr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intentId: intent1.intentId,
          intentToken: intent1.intentToken,
          utrNumber: validUtr1,
          upiAppSelected: 'Google Pay',
          customerOutcome: 'completed',
        }),
      });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.ok, true);
      assert.equal(data.intent.status, 'utr_submitted');
      assert.notEqual(data.intent.status, 'verified_paid');
      assert.equal(data.intent.utrNumber, validUtr1.toUpperCase());
    });

    await runTest('Reject duplicate UTR replay across a second order with 409', async () => {
      const create2 = await fetch(`${baseUrl}/api/payments/upi/create-intent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: orderId2,
          items: [{ productId: 'p2', unitPrice: 500, quantity: 1 }],
          deliveryFee: 0,
          couponDiscount: 0,
          clientPayableAmount: 500,
          customerName: 'Second Buyer',
          customerPhone: '9876543211',
        }),
      });
      assert.equal(create2.status, 201);
      const create2Json: any = await create2.json();
      intent2 = create2Json.intent;

      const replayRes = await fetch(`${baseUrl}/api/payments/upi/submit-utr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intentId: intent2.intentId,
          intentToken: intent2.intentToken,
          utrNumber: validUtr1,
          customerOutcome: 'completed',
        }),
      });
      assert.equal(replayRes.status, 409);
      const replayJson: any = await replayRes.json();
      assert.match(replayJson.error, /duplicate utr|already submitted/i);
    });

    await runTest('Block unauthenticated and non-Finance roles from /api/payments/upi/:intentId/verify', async () => {
      const unauthRes = await fetch(`${baseUrl}/api/payments/upi/${intent1.intentId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approve', bankVerifiedAmount: 1258 }),
      });
      assert.equal(unauthRes.status, 401);

      // Login as Super Admin & issue Finance + Dispatch tokens
      const loginRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'TestSuperAdminPass!2026' }),
      });
      assert.equal(loginRes.status, 200);
      superAdminToken = ((await loginRes.json()) as any).token;

      const dispIssue = await fetch(`${baseUrl}/api/rbac/session/issue`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${superAdminToken}`,
        },
        body: JSON.stringify({
          id: 'usr-disp-upi-test',
          name: 'Dispatch Tester',
          email: 'disp.upi@javed-electronics.in',
          role: 'dispatch_staff',
          department: 'dispatch',
        }),
      });
      assert.equal(dispIssue.status, 200);
      dispatchToken = ((await dispIssue.json()) as any).token;

      const finIssue = await fetch(`${baseUrl}/api/rbac/session/issue`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${superAdminToken}`,
        },
        body: JSON.stringify({
          id: 'usr-fin-upi-test',
          name: 'Finance Tester',
          email: 'fin.upi@javed-electronics.in',
          role: 'finance_admin',
          department: 'finance',
        }),
      });
      assert.equal(finIssue.status, 200);
      financeToken = ((await finIssue.json()) as any).token;

      const dispVerify = await fetch(`${baseUrl}/api/payments/upi/${intent1.intentId}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${dispatchToken}`,
        },
        body: JSON.stringify({ decision: 'approve', bankVerifiedAmount: 1258 }),
      });
      assert.equal(dispVerify.status, 403);
    });

    await runTest('Block Finance approval when bankVerifiedAmount mismatches expectedAmount (₹100 vs ₹1,258)', async () => {
      const mismatchRes = await fetch(`${baseUrl}/api/payments/upi/${intent1.intentId}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${financeToken}`,
        },
        body: JSON.stringify({
          decision: 'approve',
          bankVerifiedAmount: 100,
          verificationNote: 'Customer edited amount to ₹100',
        }),
      });
      assert.equal(mismatchRes.status, 400);
      const mismatchJson: any = await mismatchRes.json();
      assert.match(mismatchJson.error, /mismatch/i);
    });

    await runTest('Approve Finance verification ONLY when exact bankVerifiedAmount (₹1,258.00) matches', async () => {
      const approveRes = await fetch(`${baseUrl}/api/payments/upi/${intent1.intentId}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${financeToken}`,
        },
        body: JSON.stringify({
          decision: 'approve',
          bankVerifiedAmount: 1258,
          verificationNote: 'Credited in HDFC Current A/c',
        }),
      });
      assert.equal(approveRes.status, 200);
      const approveJson: any = await approveRes.json();
      assert.equal(approveJson.ok, true);
      assert.equal(approveJson.intent.status, 'verified_paid');
      assert.equal(approveJson.intent.bankVerifiedAmount, 1258);
    });

    await runTest('Finance can reject unverified/failed UPI intent cleanly', async () => {
      const rejectRes = await fetch(`${baseUrl}/api/payments/upi/${intent2.intentId}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${financeToken}`,
        },
        body: JSON.stringify({
          decision: 'reject',
          rejectionReason: 'Credit not found in merchant bank statement',
        }),
      });
      assert.equal(rejectRes.status, 200);
      const rejectJson: any = await rejectRes.json();
      assert.equal(rejectJson.ok, true);
      assert.equal(rejectJson.intent.status, 'rejected');
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
