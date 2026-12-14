/**
 * Automated End-to-End RBAC, Department Isolation, Privilege Escalation & Live Express API Security Test Suite
 * Run: RBAC_TEST_MODE=1 npx tsx scripts/rbac-security.test.ts
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  DEFAULT_RBAC_ROLES,
  RBAC_MODULES,
  evaluateAccess,
  evaluatePortalRouteAccess,
  computeSecurityHealthReport,
} from '../src/utils/rbacEngine';
import type { RbacSubject } from '../src/types/rbac';

process.env.RBAC_TEST_MODE = '1';
process.env.ADMIN_API_PASSCODE = 'TestSuperAdminPass!2026';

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

function makeSubject(overrides: Partial<RbacSubject>): RbacSubject {
  return {
    id: 'usr-test',
    name: 'Test User',
    email: 'test@javed-electronics.in',
    role: 'customer',
    isAuthenticated: true,
    isActive: true,
    accountStatus: 'active',
    adminApprovalStatus: 'approved',
    ...overrides,
  };
}

async function main() {
  console.log('\n=== 1. RBAC ENGINE & DENY-BY-DEFAULT POLICY TESTS ===');

  await runTest('Deny unauthenticated subjects by default on protected modules', () => {
    const anon = makeSubject({ isAuthenticated: false, role: 'super_admin' });
    const res = evaluateAccess(anon, 'finance', 'view', DEFAULT_RBAC_ROLES);
    assert.equal(res.allowed, false);
  });

  await runTest('Deny pending-admin-approval staff accounts from all operational modules', () => {
    const pendingFinance = makeSubject({
      role: 'finance_admin',
      department: 'finance',
      adminApprovalStatus: 'pending_admin_approval',
    });
    const res = evaluateAccess(pendingFinance, 'finance', 'view', DEFAULT_RBAC_ROLES);
    assert.equal(res.allowed, false);
    assert.match(res.reason, /pending Super Admin approval/i);
  });

  await runTest('Deny suspended or inactive accounts even with valid role', () => {
    const suspended = makeSubject({
      role: 'dispatch_manager',
      department: 'dispatch',
      accountStatus: 'suspended',
    });
    const res = evaluateAccess(suspended, 'dispatch', 'view', DEFAULT_RBAC_ROLES);
    assert.equal(res.allowed, false);
  });

  console.log('\n=== 2. DEPARTMENT & DATA-LEVEL ISOLATION TESTS ===');

  await runTest('Finance user CANNOT access Warehouse WMS without explicit authorization', () => {
    const financeUser = makeSubject({ role: 'finance_admin', department: 'finance' });
    const wmsCheck = evaluateAccess(financeUser, 'warehouse_wms', 'view', DEFAULT_RBAC_ROLES, {
      department: 'warehouse',
    });
    assert.equal(wmsCheck.allowed, false);

    const financeCheck = evaluateAccess(financeUser, 'finance', 'approve', DEFAULT_RBAC_ROLES, {
      department: 'finance',
    });
    assert.equal(financeCheck.allowed, true);
  });

  await runTest('Warehouse user CANNOT access Financial transactions or COD approvals', () => {
    const whUser = makeSubject({ role: 'mother_hub_admin', department: 'warehouse' });
    const finCheck = evaluateAccess(whUser, 'finance', 'view', DEFAULT_RBAC_ROLES, {
      department: 'finance',
    });
    assert.equal(finCheck.allowed, false);

    const wmsCheck = evaluateAccess(whUser, 'warehouse_wms', 'manage', DEFAULT_RBAC_ROLES, {
      department: 'warehouse',
    });
    assert.equal(wmsCheck.allowed, true);
  });

  await runTest('Dispatch user CANNOT modify or approve Finance records', () => {
    const dispatchMgr = makeSubject({ role: 'dispatch_manager', department: 'dispatch' });
    const finEdit = evaluateAccess(dispatchMgr, 'finance', 'approve', DEFAULT_RBAC_ROLES, {
      department: 'finance',
    });
    assert.equal(finEdit.allowed, false);

    const dispAssign = evaluateAccess(dispatchMgr, 'dispatch', 'assign', DEFAULT_RBAC_ROLES, {
      department: 'dispatch',
    });
    assert.equal(dispAssign.allowed, true);
  });

  await runTest('Vendor CANNOT access internal Admin Dashboard, Finance, or System Settings', () => {
    const vendor = makeSubject({ role: 'vendor', department: 'vendor' });
    assert.equal(evaluateAccess(vendor, 'admin_overview', 'view', DEFAULT_RBAC_ROLES).allowed, false);
    assert.equal(evaluateAccess(vendor, 'system_settings', 'configure', DEFAULT_RBAC_ROLES).allowed, false);
    assert.equal(evaluateAccess(vendor, 'vendor_portal', 'view', DEFAULT_RBAC_ROLES).allowed, true);
  });

  await runTest('HR user CANNOT access Finance administration without explicit permission', () => {
    const hrUser = makeSubject({ role: 'hr_manager', department: 'hr' });
    assert.equal(evaluateAccess(hrUser, 'finance', 'view', DEFAULT_RBAC_ROLES).allowed, false);
    assert.equal(evaluateAccess(hrUser, 'hr_staff', 'view', DEFAULT_RBAC_ROLES).allowed, true);
  });

  await runTest('Rider CANNOT access or deposit another rider COD wallet (owner isolation)', () => {
    const riderA = makeSubject({
      id: 'usr-rider-1',
      role: 'delivery_staff',
      department: 'delivery',
      linkedRiderId: 'rider-1',
    });
    const ownCod = evaluateAccess(riderA, 'rider_portal', 'create', DEFAULT_RBAC_ROLES, {
      department: 'delivery',
      ownerRiderId: 'rider-1',
    });
    assert.equal(ownCod.allowed, true);

    const otherRiderCod = evaluateAccess(riderA, 'rider_portal', 'create', DEFAULT_RBAC_ROLES, {
      department: 'delivery',
      ownerRiderId: 'rider-2',
    });
    assert.equal(otherRiderCod.allowed, false);
  });

  await runTest('Seller / Outlet Manager CANNOT access another seller or unauthorized outlet data', () => {
    const sellerA = makeSubject({
      id: 'usr-outlet-a',
      role: 'outlet_owner',
      department: 'store',
      outletId: 'out_hazratganj',
      allowedOutletIds: ['out_hazratganj'],
    });
    const ownOutlet = evaluateAccess(sellerA, 'orders', 'view', DEFAULT_RBAC_ROLES, {
      outletId: 'out_hazratganj',
      ownerSellerId: 'usr-outlet-a',
    });
    assert.equal(ownOutlet.allowed, true);

    const otherOutlet = evaluateAccess(sellerA, 'orders', 'view', DEFAULT_RBAC_ROLES, {
      outletId: 'out_gomti_nagar',
    });
    assert.equal(otherOutlet.allowed, false);

    const otherSeller = evaluateAccess(sellerA, 'orders', 'view', DEFAULT_RBAC_ROLES, {
      ownerSellerId: 'usr-outlet-b',
    });
    assert.equal(otherSeller.allowed, false);
  });

  await runTest('Staff CANNOT modify System Settings or RBAC Security configurations', () => {
    const staffRoles = ['dispatch_staff', 'finance_staff', 'catalogue_staff', 'marketing_staff', 'pos_user'];
    for (const r of staffRoles) {
      const staff = makeSubject({ role: r });
      assert.equal(
        evaluateAccess(staff, 'system_settings', 'configure', DEFAULT_RBAC_ROLES).allowed,
        false,
        `${r} must not configure system_settings`
      );
      assert.equal(
        evaluateAccess(staff, 'rbac_security', 'manage', DEFAULT_RBAC_ROLES).allowed,
        false,
        `${r} must not manage rbac_security`
      );
    }
  });

  console.log('\n=== 3. MULTI-ROLE, TEMPORARY GRANTS, EXPIRY & REVOCATION TESTS ===');

  await runTest('Temporary time-bound grant allows access while active, blocks when expired or revoked', () => {
    const futureIso = new Date(Date.now() + 3600_000).toISOString();
    const pastIso = new Date(Date.now() - 3600_000).toISOString();

    const hrWithTempGrant = makeSubject({
      role: 'hr_manager',
      department: 'hr',
      temporaryGrants: [
        {
          id: 'tg-1',
          module: 'finance',
          actions: ['view', 'export'],
          expiresAt: futureIso,
          grantedBy: 'Super Admin',
          grantedAt: new Date().toISOString(),
          reason: 'Annual payroll audit',
          departmentOverride: 'finance',
        },
      ],
    });
    assert.equal(evaluateAccess(hrWithTempGrant, 'finance', 'view', DEFAULT_RBAC_ROLES).allowed, true);
    // Unrequested action (delete) still denied
    assert.equal(evaluateAccess(hrWithTempGrant, 'finance', 'delete', DEFAULT_RBAC_ROLES).allowed, false);

    // Expired grant denied
    const hrExpired = makeSubject({
      role: 'hr_manager',
      department: 'hr',
      temporaryGrants: [
        {
          id: 'tg-2',
          module: 'finance',
          actions: ['view'],
          expiresAt: pastIso,
          grantedBy: 'Super Admin',
          grantedAt: pastIso,
          reason: 'Expired audit',
          departmentOverride: 'finance',
        },
      ],
    });
    assert.equal(evaluateAccess(hrExpired, 'finance', 'view', DEFAULT_RBAC_ROLES).allowed, false);

    // Immediately revoked grant denied
    const hrRevoked = makeSubject({
      role: 'hr_manager',
      department: 'hr',
      temporaryGrants: [
        {
          id: 'tg-3',
          module: 'finance',
          actions: ['view'],
          expiresAt: futureIso,
          grantedBy: 'Super Admin',
          grantedAt: new Date().toISOString(),
          reason: 'Revoked early',
          revokedAt: new Date().toISOString(),
          revokedBy: 'Super Admin',
          departmentOverride: 'finance',
        },
      ],
    });
    assert.equal(evaluateAccess(hrRevoked, 'finance', 'view', DEFAULT_RBAC_ROLES).allowed, false);
  });

  await runTest('Direct URL route guard blocks unauthorized portal and admin tab navigation', () => {
    const dispatchUser = makeSubject({ role: 'dispatch_staff', department: 'dispatch' });
    const financeRoute = evaluatePortalRouteAccess(dispatchUser, 'finance', DEFAULT_RBAC_ROLES);
    assert.equal(financeRoute.allowed, false);

    const settingsTab = evaluatePortalRouteAccess(dispatchUser, 'rbac_security', DEFAULT_RBAC_ROLES);
    assert.equal(settingsTab.allowed, false);

    const superAdmin = makeSubject({ role: 'super_admin', department: 'executive' });
    assert.equal(evaluatePortalRouteAccess(superAdmin, 'rbac_security', DEFAULT_RBAC_ROLES).allowed, true);
  });

  await runTest('Security Health Report computes deterministic real score & flags conflicts', () => {
    const report = computeSecurityHealthReport({
      accounts: [
        makeSubject({ id: 'u1', role: 'super_admin' }),
        makeSubject({ id: 'u2', role: 'finance_admin' }),
        makeSubject({ id: 'u3', role: 'supplier' }), // deprecated alias
      ],
      roles: DEFAULT_RBAC_ROLES,
      auditLogs: [],
    });
    assert.equal(report.totalUsers, 3);
    assert.equal(report.rlsPolicyCoveragePct, 100);
    assert.equal(report.apiPolicyCoveragePct, 100);
    assert.ok(report.healthScore >= 0 && report.healthScore <= 100);
    assert.ok(report.conflicts.some((c) => c.classification === 'REMOVE'));
    assert.equal(RBAC_MODULES.length, 23);
  });

  console.log('\n=== 4. LIVE EXPRESS BACKEND API AUTHORIZATION & IMMUTABILITY TESTS ===');

  const { app } = await import('../server');
  const server: http.Server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await runTest('Unauthenticated requests to protected APIs return 401 (even with spoofed x-user-role header)', async () => {
      const endpoints = [
        { method: 'POST', path: '/api/ai/product-assistant', body: { rawTitle: 'Test' } },
        { method: 'POST', path: '/api/shipping/shiprocket/sync-status', body: { orderId: 'ORD-1', awbCode: 'AWB1' } },
        { method: 'GET', path: '/api/seo/audit' },
        { method: 'GET', path: '/api/rbac/roles' },
        { method: 'GET', path: '/api/rbac/audit-logs' },
        { method: 'GET', path: '/api/rbac/health' },
      ];

      for (const ep of endpoints) {
        const res = await fetch(`${baseUrl}${ep.path}`, {
          method: ep.method,
          headers: {
            'Content-Type': 'application/json',
            'x-user-role': 'super_admin',
            'x-is-admin': 'true',
          },
          body: ep.body ? JSON.stringify(ep.body) : undefined,
        });
        assert.equal(res.status, 401, `${ep.method} ${ep.path} must return 401 without valid Bearer token`);
      }
    });

    // Authenticate as Super Admin using server passcode
    let superAdminToken = '';
    await runTest('Super Admin login issues verified server Bearer token and accesses RBAC APIs', async () => {
      const loginRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'TestSuperAdminPass!2026' }),
      });
      assert.equal(loginRes.status, 200);
      const loginJson: any = await loginRes.json();
      assert.ok(loginJson.token);
      superAdminToken = loginJson.token;

      const rolesRes = await fetch(`${baseUrl}/api/rbac/roles`, {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      assert.equal(rolesRes.status, 200);
      const rolesJson: any = await rolesRes.json();
      assert.ok(Array.isArray(rolesJson.roles) && rolesJson.roles.length >= 25);
    });

    await runTest('Finance token is ALLOWED on /api/rbac/me, DENIED (403) on Dispatch, SEO, Catalogue AI & RBAC Admin APIs', async () => {
      const issueRes = await fetch(`${baseUrl}/api/rbac/session/issue`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${superAdminToken}`,
        },
        body: JSON.stringify({
          id: 'usr-fin-test',
          name: 'Finance Tester',
          email: 'fin.test@javed-electronics.in',
          role: 'finance_admin',
          department: 'finance',
        }),
      });
      assert.equal(issueRes.status, 200);
      const { token: financeToken }: any = await issueRes.json();

      const meRes = await fetch(`${baseUrl}/api/rbac/me`, {
        headers: { Authorization: `Bearer ${financeToken}` },
      });
      assert.equal(meRes.status, 200);

      const blockedCalls = [
        { method: 'POST', path: '/api/shipping/shiprocket/sync-status', body: { orderId: 'ORD-1', awbCode: 'AWB1' } },
        { method: 'POST', path: '/api/ai/product-assistant', body: { rawTitle: 'Phone' } },
        { method: 'GET', path: '/api/seo/audit' },
        { method: 'GET', path: '/api/rbac/roles' },
        { method: 'POST', path: '/api/twa/config', body: { packageName: 'com.test.app' } },
      ];

      for (const call of blockedCalls) {
        const r = await fetch(`${baseUrl}${call.path}`, {
          method: call.method,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${financeToken}`,
            'x-user-role': 'super_admin',
          },
          body: call.body ? JSON.stringify(call.body) : undefined,
        });
        assert.equal(r.status, 403, `Finance token must be blocked (403) on ${call.method} ${call.path}`);
      }
    });

    await runTest('Dispatch Manager token is ALLOWED on Shiprocket sync-status (200) and DENIED (403) on RBAC Admin', async () => {
      const issueRes = await fetch(`${baseUrl}/api/rbac/session/issue`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${superAdminToken}`,
        },
        body: JSON.stringify({
          id: 'usr-disp-test',
          name: 'Dispatch Tester',
          email: 'disp.test@javed-electronics.in',
          role: 'dispatch_manager',
          department: 'dispatch',
        }),
      });
      const { token: dispatchToken }: any = await issueRes.json();

      const syncRes = await fetch(`${baseUrl}/api/shipping/shiprocket/sync-status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${dispatchToken}`,
        },
        body: JSON.stringify({ orderId: 'ORD-TEST-1', awbCode: 'AWB-TEST-123', isCod: true }),
      });
      assert.equal(syncRes.status, 200);

      const rbacRes = await fetch(`${baseUrl}/api/rbac/roles`, {
        headers: { Authorization: `Bearer ${dispatchToken}` },
      });
      assert.equal(rbacRes.status, 403);
    });

    await runTest('Immutable audit logs reject PUT, PATCH, and DELETE with 403 even for Super Admin', async () => {
      for (const method of ['PUT', 'PATCH', 'DELETE']) {
        const res = await fetch(`${baseUrl}/api/rbac/audit-logs/srv-audit-1`, {
          method,
          headers: { Authorization: `Bearer ${superAdminToken}` },
        });
        assert.equal(res.status, 403, `${method} /api/rbac/audit-logs/:id must return 403`);
      }

      const logsRes = await fetch(`${baseUrl}/api/rbac/audit-logs`, {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      assert.equal(logsRes.status, 200);
      const logsJson: any = await logsRes.json();
      assert.ok(logsJson.logs.some((l: any) => l.status === 'denied'));
    });

    await runTest('Super Admin role deactivation is strictly blocked by server API (400)', async () => {
      const res = await fetch(`${baseUrl}/api/rbac/roles/super_admin`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${superAdminToken}`,
        },
        body: JSON.stringify({ isActive: false }),
      });
      assert.equal(res.status, 400);
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  console.log(`\n========================================`);
  console.log(`RBAC SECURITY TEST SUMMARY: ${passed} passed, ${failed} failed`);
  console.log(`========================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
