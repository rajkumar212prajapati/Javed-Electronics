import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

const TEST_PORT = 3097;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const ADMIN_PASSCODE = 'MultiDomainTest#2026!';

async function waitForServer(timeoutMs = 20000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // Waiting for boot
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Isolated Multi-Domain E2E server did not become healthy in time.');
}

async function req(
  path: string,
  options: {
    method?: string;
    host?: string;
    origin?: string;
    token?: string;
    cookie?: string;
    xRequestedWith?: boolean;
    body?: unknown;
  } = {}
) {
  const headers: Record<string, string> = {};
  if (options.host) headers['X-Forwarded-Host'] = options.host;
  if (options.origin) headers['Origin'] = options.origin;
  if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
  if (options.cookie) headers['Cookie'] = options.cookie;
  if (options.xRequestedWith) headers['X-Requested-With'] = 'XMLHttpRequest';
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${BASE_URL}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Non-JSON response
  }
  return { res, json, text };
}

async function run() {
  console.log(`Starting isolated Multi-Domain E2E server on port ${TEST_PORT}...`);
  const child = spawn(
    'npx',
    ['tsx', 'server.ts', '--port', String(TEST_PORT)],
    {
      env: {
        ...process.env,
        NODE_ENV: 'development',
        DOMAIN_TEST_ISOLATED: '1',
        AFFILIATE_TEST_ISOLATED: '1',
        DARK_STORE_TEST_ISOLATED: '1',
        LEGAL_TEST_ISOLATED: '1',
        DEVICE_TEST_ISOLATED: '1',
        WHATSAPP_TEST_ISOLATED: '1',
        ADMIN_API_PASSCODE: ADMIN_PASSCODE,
        PRIMARY_ROOT_DOMAIN: 'javedelectronics.in',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  try {
    await waitForServer();
    console.log('Isolated server healthy.');

    // 1. All 7 canonical domains + apex alias resolve cleanly
    const expectedPairs: Array<[string, string]> = [
      ['www.javedelectronics.in', 'storefront'],
      ['javedelectronics.in', 'storefront'],
      ['admin.javedelectronics.in', 'admin'],
      ['warehouse.javedelectronics.in', 'warehouse'],
      ['store.javedelectronics.in', 'store'],
      ['rider.javedelectronics.in', 'rider'],
      ['ops.javedelectronics.in', 'ops'],
      ['finance.javedelectronics.in', 'finance'],
    ];
    for (const [host, expectedModule] of expectedPairs) {
      const r = await req('/api/domains/resolve', { host });
      assert.equal(r.res.status, 200, `Expected 200 for ${host}`);
      assert.equal(r.json?.domainContext?.resolutionStatus, 'matched');
      assert.equal(r.json?.domainContext?.module, expectedModule, `Module mismatch for ${host}`);
      assert.equal(r.res.headers.get('x-domain-module'), expectedModule);
    }
    console.log('  [PASS] 1. All 7 production domains + apex alias resolve to exact modules');

    // 2. Unknown domain returns HTTP 404 on /api/domains/resolve and protected /api/*
    const unknownResolve = await req('/api/domains/resolve', { host: 'rogue.javedelectronics.in' });
    assert.equal(unknownResolve.res.status, 404);
    assert.equal(unknownResolve.json?.domainContext?.resolutionStatus, 'unknown_domain');

    const unknownApi = await req('/api/rbac/me', { host: 'unknown-host.example.com' });
    assert.equal(unknownApi.res.status, 404);
    assert.equal(unknownApi.json?.code, 'UNKNOWN_DOMAIN');
    console.log('  [PASS] 2. Unknown domains return strict HTTP 404 on API and resolution endpoints');

    // 3. Malformed Host header rejected with 400
    const badHost = await req('/api/domains/resolve', { host: 'invalid host$$$' });
    assert.equal(badHost.res.status, 400);
    console.log('  [PASS] 3. Malformed Host headers rejected with HTTP 400');

    // 4. Strict allowlisted CORS policy
    const allowedCors = await req('/api/domains/resolve', {
      method: 'OPTIONS',
      host: 'admin.javedelectronics.in',
      origin: 'https://finance.javedelectronics.in',
    });
    assert.equal(allowedCors.res.status, 204);
    assert.equal(allowedCors.res.headers.get('access-control-allow-origin'), 'https://finance.javedelectronics.in');
    assert.equal(allowedCors.res.headers.get('access-control-allow-credentials'), 'true');

    const blockedCors = await req('/api/domains/resolve', {
      method: 'OPTIONS',
      host: 'admin.javedelectronics.in',
      origin: 'https://evil-attacker.example.org',
    });
    assert.equal(blockedCors.res.status, 403);
    assert.equal(blockedCors.res.headers.get('access-control-allow-origin'), null);
    console.log('  [PASS] 4. Strict allowlisted CORS permits subdomains and blocks external origins');

    // 5. Backend API module isolation: storefront cannot invoke admin-only endpoints
    const storefrontBlocked = await req('/api/admin/auth/status', {
      host: 'www.javedelectronics.in',
    });
    assert.equal(storefrontBlocked.res.status, 403);
    assert.equal(storefrontBlocked.json?.code, 'DOMAIN_MODULE_FORBIDDEN');
    console.log('  [PASS] 5. Storefront domain blocked from invoking operational admin APIs (403)');

    // 6. Super Admin login issues Bearer token + Cross-Subdomain HttpOnly Cookie
    const loginRes = await req('/api/admin/auth/login', {
      method: 'POST',
      host: 'admin.javedelectronics.in',
      origin: 'https://admin.javedelectronics.in',
      xRequestedWith: true,
      body: { passcode: ADMIN_PASSCODE },
    });
    assert.equal(loginRes.res.status, 200);
    assert.ok(loginRes.json?.token, 'Expected admin Bearer token');
    const setCookieHeader = loginRes.res.headers.get('set-cookie') || '';
    assert.ok(setCookieHeader.includes('je_rbac_session='), 'Expected je_rbac_session cookie');
    assert.ok(setCookieHeader.includes('HttpOnly'), 'Expected HttpOnly cookie');
    assert.ok(setCookieHeader.includes('Secure'), 'Expected Secure cookie');
    assert.ok(setCookieHeader.includes('SameSite=None'), 'Expected SameSite=None cookie');
    assert.ok(setCookieHeader.includes('Domain=.javedelectronics.in'), 'Expected cross-subdomain root Domain=.javedelectronics.in');

    const cookiePair = setCookieHeader.split(';')[0];
    const adminToken = loginRes.json.token as string;
    console.log('  [PASS] 6. Login emits cross-subdomain HttpOnly/Secure/SameSite=None cookie');

    // 7. Cross-subdomain cookie authenticates requests on finance.javedelectronics.in + CSRF guard
    const crossDomainRead = await req('/api/rbac/me', {
      host: 'finance.javedelectronics.in',
      cookie: cookiePair,
    });
    assert.equal(crossDomainRead.res.status, 200);
    assert.equal(crossDomainRead.json?.subject?.role, 'super_admin');

    // Cookie-authenticated mutation WITHOUT allowed Origin or X-Requested-With is rejected
    const csrfBlocked = await req('/api/domains/custom', {
      method: 'POST',
      host: 'admin.javedelectronics.in',
      cookie: cookiePair,
      body: { hostname: 'csrf-test.example.in', module: 'store' },
    });
    assert.equal(csrfBlocked.res.status, 401);
    console.log('  [PASS] 7. Cross-subdomain cookie works across subdomains & CSRF guard blocks unverified mutations');

    // 8. RBAC role-to-domain isolation: delivery_staff blocked on admin & finance subdomains
    const riderSession = await req('/api/rbac/session/issue', {
      method: 'POST',
      host: 'admin.javedelectronics.in',
      token: adminToken,
      body: { id: 'rider-test-1', name: 'Test Rider', email: 'rider@javedelectronics.in', role: 'delivery_staff' },
    });
    assert.equal(riderSession.res.status, 200);
    const riderToken = riderSession.json.token as string;

    const riderOnAdminConfig = await req('/api/domains/config', {
      host: 'admin.javedelectronics.in',
      token: riderToken,
    });
    assert.equal(riderOnAdminConfig.res.status, 403);

    const riderOnFinance = await req('/api/affiliate/dashboard', {
      host: 'finance.javedelectronics.in',
      token: riderToken,
    });
    assert.equal(riderOnFinance.res.status, 403);
    console.log('  [PASS] 8. Unauthorized roles blocked from other operational subdomains on backend APIs');

    // 9. Custom domain full CRUD lifecycle + system domain deletion protection
    const addCustom = await req('/api/domains/custom', {
      method: 'POST',
      host: 'admin.javedelectronics.in',
      token: adminToken,
      body: {
        hostname: 'b2b.partner-electronics.in',
        module: 'store',
        label: 'Partner Store Ops',
        description: 'Custom franchise store portal',
      },
    });
    assert.equal(addCustom.res.status, 201);
    const customId = addCustom.json.record.id as string;

    const customResolveActive = await req('/api/domains/resolve', {
      host: 'b2b.partner-electronics.in',
    });
    assert.equal(customResolveActive.res.status, 200);
    assert.equal(customResolveActive.json?.domainContext?.module, 'store');

    // Disable custom domain -> resolves as 404
    const disableCustom = await req(`/api/domains/${customId}`, {
      method: 'PATCH',
      host: 'admin.javedelectronics.in',
      token: adminToken,
      body: { isActive: false },
    });
    assert.equal(disableCustom.res.status, 200);
    const customResolveDisabled = await req('/api/domains/resolve', {
      host: 'b2b.partner-electronics.in',
    });
    assert.equal(customResolveDisabled.res.status, 404);

    // Core domain cannot be deleted
    const deleteCore = await req('/api/domains/dom-storefront', {
      method: 'DELETE',
      host: 'admin.javedelectronics.in',
      token: adminToken,
    });
    assert.equal(deleteCore.res.status, 400);

    // Delete custom domain cleanly
    const deleteCustom = await req(`/api/domains/${customId}`, {
      method: 'DELETE',
      host: 'admin.javedelectronics.in',
      token: adminToken,
    });
    assert.equal(deleteCustom.res.status, 200);
    console.log('  [PASS] 9. Custom domain CRUD, activation toggle, and core-domain delete protection verified');

    // 10. Logout invalidates session token & clears cross-subdomain cookie
    const logoutRes = await req('/api/domains/session/logout', {
      method: 'POST',
      host: 'admin.javedelectronics.in',
      cookie: cookiePair,
      origin: 'https://admin.javedelectronics.in',
    });
    assert.equal(logoutRes.res.status, 200);
    const clearCookie = logoutRes.res.headers.get('set-cookie') || '';
    assert.ok(clearCookie.includes('Max-Age=0'), 'Expected Max-Age=0 cookie clearance');

    const postLogoutMe = await req('/api/rbac/me', {
      host: 'admin.javedelectronics.in',
      cookie: cookiePair,
    });
    assert.equal(postLogoutMe.res.status, 401);
    console.log('  [PASS] 10. Logout revokes server session and clears cross-subdomain cookie');

    console.log('\nALL 10/10 MULTI-DOMAIN ROUTING E2E SCENARIOS PASSED!');
  } finally {
    child.kill('SIGKILL');
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Multi-Domain E2E test failed:', err);
    process.exit(1);
  });
