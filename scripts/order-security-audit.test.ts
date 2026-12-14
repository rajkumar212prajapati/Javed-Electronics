import http from 'http';
import assert from 'assert';

process.env.RBAC_TEST_MODE = '1';
process.env.ORDER_SECURITY_TEST_ISOLATED = '1';
process.env.ADMIN_API_PASSCODE = 'TestOrderSecPass!2026';

import {
  ORDER_ACCESS_DENIED_MESSAGE,
  canUserAccessOrder,
  doesOrderBelongToCustomer,
  filterOrdersForUser,
  inspectOrderUrlAttempt,
  normalizeOrderPhone,
} from '../src/utils/orderSecurity.ts';
import { buildOrderTrackingUrl } from '../src/utils/qrcode.ts';
import { INITIAL_ORDERS } from '../src/data/mockData.ts';

async function httpJson(
  baseUrl: string,
  method: string,
  urlPath: string,
  options?: { token?: string; body?: unknown; host?: string }
): Promise<{ status: number; headers: Headers; data: any }> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (options?.token) headers['Authorization'] = `Bearer ${options.token}`;
  if (options?.host) headers['X-Simulated-Host'] = options.host;
  if (options?.body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, headers: res.headers, data };
}

async function runTests() {
  const { app } = await import('../server.ts');
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string', 'Failed to bind test server port');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let passed = 0;
  const check = (name: string, fn: () => void | Promise<void>) => ({ name, fn });

  const tests = [
    check('1. Unauthenticated requests to all order APIs are strictly blocked with 401 and no-store', async () => {
      const r1 = await httpJson(baseUrl, 'GET', '/api/orders/my', { host: 'www.jemart.co.in' });
      assert.strictEqual(r1.status, 401);
      assert.strictEqual(r1.data.code, 'AUTH_REQUIRED');
      assert(String(r1.headers.get('cache-control') || '').includes('no-store'));

      const r2 = await httpJson(baseUrl, 'POST', '/api/orders/lookup', {
        host: 'www.jemart.co.in',
        body: { orderId: 'JE-2026-000098' },
      });
      assert.strictEqual(r2.status, 401);

      const r3 = await httpJson(baseUrl, 'GET', '/api/orders/JE-2026-000098', { host: 'www.jemart.co.in' });
      assert.strictEqual(r3.status, 401);

      const r4 = await httpJson(baseUrl, 'GET', '/api/orders/access/ord_00000000000000000000000000000000', {
        host: 'www.jemart.co.in',
      });
      assert.strictEqual(r4.status, 401);

      const unauthList = filterOrdersForUser({
        orders: INITIAL_ORDERS,
        user: null,
        role: 'customer',
        isAuthenticated: false,
      });
      assert.strictEqual(unauthList.length, 0);
    }),

    check('2. Customer A & Customer B receive strictly isolated order lists (zero cross-customer leak)', async () => {
      const adminLogin = await httpJson(baseUrl, 'POST', '/api/admin/auth/login', {
        body: { passcode: 'TestOrderSecPass!2026' },
      });
      assert.strictEqual(adminLogin.status, 200);
      const adminToken = adminLogin.data.token as string;

      const custASession = await httpJson(baseUrl, 'POST', '/api/rbac/session/issue', {
        token: adminToken,
        body: {
          id: 'cust-farhan-01',
          name: 'Farhan Siddiqui',
          email: 'farhan.s@example.com',
          phone: '+91 98201 44190',
          role: 'customer',
        },
      });
      assert.strictEqual(custASession.status, 200);
      const tokenA = custASession.data.token as string;

      const custBSession = await httpJson(baseUrl, 'POST', '/api/rbac/session/issue', {
        token: adminToken,
        body: {
          id: 'cust-sneha-02',
          name: 'Sneha Deshmukh',
          email: 'sneha.d@example.com',
          phone: '+91 98670 33102',
          role: 'customer',
        },
      });
      assert.strictEqual(custBSession.status, 200);
      const tokenB = custBSession.data.token as string;

      const ordersA = await httpJson(baseUrl, 'GET', '/api/orders/my', {
        token: tokenA,
        host: 'www.jemart.co.in',
      });
      assert.strictEqual(ordersA.status, 200);
      assert(ordersA.data.orders.some((v: any) => v.order.id === 'JE-2026-000098'), 'Customer A should see own order');
      assert(!ordersA.data.orders.some((v: any) => v.order.id === 'JE-2026-000099'), 'Customer A must NOT see Customer B order');

      const ordersB = await httpJson(baseUrl, 'GET', '/api/orders/my', {
        token: tokenB,
        host: 'www.jemart.co.in',
      });
      assert.strictEqual(ordersB.status, 200);
      assert(ordersB.data.orders.some((v: any) => v.order.id === 'JE-2026-000099'), 'Customer B should see own order');
      assert(!ordersB.data.orders.some((v: any) => v.order.id === 'JE-2026-000098'), 'Customer B must NOT see Customer A order');
    }),

    check('3. Cross-customer Order ID lookup & opaque token replay are blocked with uniform error (zero metadata leak)', async () => {
      const adminLogin = await httpJson(baseUrl, 'POST', '/api/admin/auth/login', {
        body: { passcode: 'TestOrderSecPass!2026' },
      });
      const adminToken = adminLogin.data.token as string;

      const custA = await httpJson(baseUrl, 'POST', '/api/rbac/session/issue', {
        token: adminToken,
        body: {
          id: 'cust-farhan-idor',
          name: 'Farhan Siddiqui',
          email: 'farhan.s@example.com',
          phone: '+91 98201 44190',
          role: 'customer',
        },
      });
      const custB = await httpJson(baseUrl, 'POST', '/api/rbac/session/issue', {
        token: adminToken,
        body: {
          id: 'cust-sneha-idor',
          name: 'Sneha Deshmukh',
          email: 'sneha.d@example.com',
          phone: '+91 98670 33102',
          role: 'customer',
        },
      });
      const tokenA = custA.data.token as string;
      const tokenB = custB.data.token as string;

      // Customer A probes Customer B's real Order ID
      const crossProbe = await httpJson(baseUrl, 'POST', '/api/orders/lookup', {
        token: tokenA,
        host: 'www.jemart.co.in',
        body: { orderId: 'JE-2026-000099' },
      });
      assert.strictEqual(crossProbe.status, 404);
      assert.strictEqual(crossProbe.data.error, ORDER_ACCESS_DENIED_MESSAGE);
      assert.strictEqual(crossProbe.data.order, undefined);

      // Compare with nonexistent Order ID -> identical response shape & status (no oracle)
      const missingProbe = await httpJson(baseUrl, 'POST', '/api/orders/lookup', {
        token: tokenA,
        host: 'www.jemart.co.in',
        body: { orderId: 'JE-2026-999999' },
      });
      assert.strictEqual(missingProbe.status, 404);
      assert.strictEqual(missingProbe.data.error, ORDER_ACCESS_DENIED_MESSAGE);

      // Customer B gets valid opaque token for JE-2026-000099
      const bLookup = await httpJson(baseUrl, 'POST', '/api/orders/lookup', {
        token: tokenB,
        host: 'www.jemart.co.in',
        body: { orderId: 'JE-2026-000099' },
      });
      assert.strictEqual(bLookup.status, 200);
      assert(/^ord_[a-f0-9]{32}$/.test(bLookup.data.accessToken));

      // Customer A replays Customer B's opaque token -> strictly blocked!
      const replayRes = await httpJson(baseUrl, 'GET', `/api/orders/access/${bLookup.data.accessToken}`, {
        token: tokenA,
        host: 'www.jemart.co.in',
      });
      assert.strictEqual(replayRes.status, 404);
      assert.strictEqual(replayRes.data.error, ORDER_ACCESS_DENIED_MESSAGE);

      // Customer B can access their own order via opaque token
      const ownOpaqueRes = await httpJson(baseUrl, 'GET', `/api/orders/access/${bLookup.data.accessToken}`, {
        token: tokenB,
        host: 'www.jemart.co.in',
      });
      assert.strictEqual(ownOpaqueRes.status, 200);
      assert.strictEqual(ownOpaqueRes.data.order.id, 'JE-2026-000099');

      // Direct predictable URL /api/orders/:orderId is blocked even for authenticated owner
      const directIdUrl = await httpJson(baseUrl, 'GET', '/api/orders/JE-2026-000099', {
        token: tokenB,
        host: 'www.jemart.co.in',
      });
      assert.strictEqual(directIdUrl.status, 404);
      assert.strictEqual(directIdUrl.data.error, ORDER_ACCESS_DENIED_MESSAGE);

      // Verify cross-customer IDOR attempt was recorded in immutable RBAC audit log
      const logsRes = await httpJson(baseUrl, 'GET', '/api/rbac/audit-logs', {
        token: adminToken,
      });
      assert.strictEqual(logsRes.status, 200);
      assert(
        logsRes.data.logs.some((l: any) => l.action === 'orders.cross_customer_idor_blocked'),
        'Cross-customer IDOR attempt must be audit logged'
      );
    }),

    check('4. Logout immediately invalidates session and all bound opaque order access tokens', async () => {
      const adminLogin = await httpJson(baseUrl, 'POST', '/api/admin/auth/login', {
        body: { passcode: 'TestOrderSecPass!2026' },
      });
      const adminToken = adminLogin.data.token as string;
      const custSession = await httpJson(baseUrl, 'POST', '/api/rbac/session/issue', {
        token: adminToken,
        body: {
          id: 'cust-logout-test',
          name: 'Farhan Siddiqui',
          email: 'farhan.s@example.com',
          phone: '+91 98201 44190',
          role: 'customer',
        },
      });
      const token = custSession.data.token as string;

      const lookup = await httpJson(baseUrl, 'POST', '/api/orders/lookup', {
        token,
        body: { orderId: 'JE-2026-000098' },
      });
      assert.strictEqual(lookup.status, 200);
      const opaqueToken = lookup.data.accessToken as string;

      // Logout
      const logoutRes = await httpJson(baseUrl, 'POST', '/api/domains/session/logout', { token });
      assert.strictEqual(logoutRes.status, 200);

      // Post-logout access using old Bearer token or old opaque token MUST fail with 401
      const afterLogout = await httpJson(baseUrl, 'GET', `/api/orders/access/${opaqueToken}`, { token });
      assert.strictEqual(afterLogout.status, 401);
    }),

    check('5. Order sync ignores spoofed userId, blocks overwriting other customer orders, and separates Present vs Past', async () => {
      const adminLogin = await httpJson(baseUrl, 'POST', '/api/admin/auth/login', {
        body: { passcode: 'TestOrderSecPass!2026' },
      });
      const adminToken = adminLogin.data.token as string;
      const custA = await httpJson(baseUrl, 'POST', '/api/rbac/session/issue', {
        token: adminToken,
        body: {
          id: 'cust-farhan-sync',
          name: 'Farhan Siddiqui',
          email: 'farhan.s@example.com',
          phone: '+91 98201 44190',
          role: 'customer',
        },
      });
      const tokenA = custA.data.token as string;

      // Attempt to overwrite Customer B's order -> blocked
      const overwriteAttempt = await httpJson(baseUrl, 'POST', '/api/orders/sync', {
        token: tokenA,
        body: { order: { id: 'JE-2026-000099', orderStatus: 'cancelled' } },
      });
      assert.strictEqual(overwriteAttempt.status, 404);

      // Create new active order with spoofed userId -> bound strictly to Customer A
      const createActive = await httpJson(baseUrl, 'POST', '/api/orders/sync', {
        token: tokenA,
        body: {
          order: {
            id: 'JE-2026-ACTIVE-01',
            userId: 'cust-sneha-spoofed',
            orderStatus: 'out_for_delivery',
            finalTotal: 1999,
          },
        },
      });
      assert.strictEqual(createActive.status, 201);
      assert.strictEqual(createActive.data.order.userId, 'cust-farhan-sync');
      assert.strictEqual(createActive.data.bucket, 'active');

      // Verify active vs past bucket isolation
      const myRes = await httpJson(baseUrl, 'GET', '/api/orders/my', { token: tokenA });
      assert.strictEqual(myRes.status, 200);
      assert(myRes.data.activeOrders.some((v: any) => v.order.id === 'JE-2026-ACTIVE-01'));
      assert(myRes.data.pastOrders.some((v: any) => v.order.id === 'JE-2026-000098'));
      assert(!myRes.data.activeOrders.some((v: any) => v.order.id === 'JE-2026-000098'));
    }),

    check('6. Name-collision IDOR & partial phone matching are strictly blocked in client orderSecurity utils', () => {
      const farhanOrder = INITIAL_ORDERS.find((o) => o.id === 'JE-2026-000098')!;
      assert(farhanOrder, 'Seeded order JE-2026-000098 must exist');

      // Attacker edits their display name to exact match "Farhan Siddiqui"
      const attacker = {
        id: 'cust-attacker-99',
        name: 'Farhan Siddiqui',
        phone: '+91 90000 11111',
        email: 'attacker@example.com',
        role: 'customer' as const,
        referralCode: '',
        savedAddresses: [],
        rewardBalance: 0,
      };
      assert.strictEqual(doesOrderBelongToCustomer(farhanOrder, attacker), false);
      assert.strictEqual(
        canUserAccessOrder({
          order: farhanOrder,
          user: attacker,
          role: 'customer',
          isAuthenticated: true,
        }),
        false
      );

      // Partial phone fragment must never match
      assert.strictEqual(normalizeOrderPhone('98201'), '');
      assert.strictEqual(normalizeOrderPhone('+91 98201 44190'), '9820144190');
    }),

    check('7. Dynamic sequential Order IDs and sensitive query params in URLs are detected & never generated', () => {
      const dynCheck = inspectOrderUrlAttempt('/orders/ORD-1024', '');
      assert.strictEqual(dynCheck.isOrdersPath, true);
      assert.strictEqual(dynCheck.hadDynamicOrderSegment, true);
      assert.strictEqual(dynCheck.opaqueTokenFromPath, null);

      const queryCheck = inspectOrderUrlAttempt('/', '?trackOrder=JE-2026-000098&phone=9820144190');
      assert.strictEqual(queryCheck.hadSensitiveQueryParams, true);

      const cleanCheck = inspectOrderUrlAttempt('/orders', '');
      assert.strictEqual(cleanCheck.isOrdersPath, true);
      assert.strictEqual(cleanCheck.hadDynamicOrderSegment, false);
      assert.strictEqual(cleanCheck.hadSensitiveQueryParams, false);

      const opaqueCheck = inspectOrderUrlAttempt('/orders/ord_0123456789abcdef0123456789abcdef', '');
      assert.strictEqual(opaqueCheck.hadDynamicOrderSegment, false);
      assert.strictEqual(opaqueCheck.opaqueTokenFromPath, 'ord_0123456789abcdef0123456789abcdef');

      // QR/tracking URL builder must never embed raw orderId or ?trackOrder=
      const generatedUrl = buildOrderTrackingUrl('JE-2026-000098');
      assert(!generatedUrl.includes('JE-2026-000098'), 'Raw Order ID must never appear in tracking URL');
      assert(!generatedUrl.includes('trackOrder'), '?trackOrder query param must never be generated');
      assert(generatedUrl.endsWith('/orders'));
    }),
  ];

  try {
    for (const t of tests) {
      await t.fn();
      passed += 1;
      console.log(`PASS: ${t.name}`);
    }
    console.log(`\nALL ${passed}/${tests.length} ORDER SECURITY AUDIT TESTS PASSED.`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

runTests().catch((err) => {
  console.error('ORDER SECURITY TEST FAILED:', err);
  process.exit(1);
});
