/**
 * Comprehensive End-to-End Test Suite for Device Detection, Device Registration,
 * Multi-Device / Multi-User Activity Tracking, Session Revocation, and RBAC Authorization.
 *
 * Covers all 10 mandatory verification scenarios + automated UA detection & risk rules:
 *  1. One account logs in on Android and Windows (multi-device user).
 *  2. One Android device logs in with two different accounts sequentially (logout -> login; NOT flagged simultaneous).
 *  3. Two accounts use the same device simultaneously with separate active sessions (flagged attention, NOT auto-blocked).
 *  4. User logs out and logs back in (reuses persistent Device ID, increments totalLogins).
 *  5. Browser storage cleared (new random UUID -> registers as a new device cleanly).
 *  6. Private browsing (ephemeral UUID -> registers cleanly with isPrivateOrEphemeral metadata).
 *  7. Device session expires (server marks expired, logs session_expired, heartbeat returns 401 valid:false).
 *  8. Admin revokes a device session & deactivates/reactivates a device (immediate server invalidation & login block).
 *  9. Unauthorized user attempts to view/revoke another user's devices (403) & non-admin accesses admin APIs (401/403).
 * 10. Automatic UA detection across Android, iPhone, iPad, iPadOS desktop-UA+touch, Windows, macOS, Linux, ChromeOS, Other.
 * 11. User self-service My Devices (list own devices without IP leak, sign out other devices, remove association).
 * 12. Repeated failed logins trigger high_risk suspicious_activity & configurable risk threshold update works.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { parseUserAgentDevice } from '../src/utils/deviceDetection.ts';

const PORT = 3096;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const ADMIN_PASSCODE = 'TestDevicePass2026!';

async function waitForServer(timeoutMs = 15000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // Retry until ready
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for test server on port ' + PORT);
}

async function api(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    adminToken?: string;
    deviceToken?: string;
    userAgent?: string;
  } = {}
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (options.adminToken) headers['Authorization'] = `Bearer ${options.adminToken}`;
  if (options.deviceToken) headers['X-Device-Session-Token'] = options.deviceToken;
  if (options.userAgent) headers['User-Agent'] = options.userAgent;

  const res = await fetch(`${BASE_URL}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function runTests() {
  const serverProc = spawn('node', ['server.ts', '--port', String(PORT)], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      DEVICE_TEST_ISOLATED: '1',
      LEGAL_TEST_ISOLATED: '1',
      ADMIN_API_PASSCODE: ADMIN_PASSCODE,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderrBuf = '';
  serverProc.stderr?.on('data', (d) => {
    stderrBuf += d.toString();
  });

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void>) {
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

  try {
    await waitForServer();

    // Authenticate admin Bearer session
    const adminLogin = await api('/api/admin/auth/login', {
      method: 'POST',
      body: { passcode: ADMIN_PASSCODE },
    });
    assert.equal(adminLogin.status, 200, 'Admin server login should succeed');
    const adminToken: string = adminLogin.data.token;
    assert.ok(adminToken, 'Admin Bearer token issued');

    // Shared test UUIDs & UAs
    const UA_ANDROID =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36';
    const UA_ANDROID_TABLET =
      'Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
    const UA_IPHONE =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1';
    const UA_IPAD =
      'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
    const UA_WINDOWS =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36 Edg/129.0.0.0';
    const UA_MACOS =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
    const UA_LINUX =
      'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0';
    const UA_CHROMEOS =
      'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';
    const UA_UNKNOWN = 'CustomSmartFridgeClient/1.0';

    const deviceAndroidA = crypto.randomUUID();
    const deviceWindowsA = crypto.randomUUID();
    const deviceSharedSeq = crypto.randomUUID();
    const deviceSharedSimul = crypto.randomUUID();

    let userAAndroidSessionId = '';
    let userAAndroidToken = '';
    let userAWindowsSessionId = '';
    let userAWindowsToken = '';
    let userBToken = '';

    // TEST 1: Automatic UA detection across all 8 categories + iPadOS touch heuristic
    await test('1. Automatic device detection classifies all 8 categories & form factors accurately', async () => {
      const rAndroid = parseUserAgentDevice(UA_ANDROID);
      assert.equal(rAndroid.deviceCategory, 'Android');
      assert.equal(rAndroid.deviceType, 'Mobile');
      assert.equal(rAndroid.browser, 'Chrome');

      const rAndroidTab = parseUserAgentDevice(UA_ANDROID_TABLET);
      assert.equal(rAndroidTab.deviceCategory, 'Android');
      assert.equal(rAndroidTab.deviceType, 'Tablet');

      const rIphone = parseUserAgentDevice(UA_IPHONE);
      assert.equal(rIphone.deviceCategory, 'iPhone');
      assert.equal(rIphone.deviceType, 'Mobile');
      assert.equal(rIphone.browser, 'Safari');

      const rIpad = parseUserAgentDevice(UA_IPAD);
      assert.equal(rIpad.deviceCategory, 'iPad');
      assert.equal(rIpad.deviceType, 'Tablet');

      const rIpadTouch = parseUserAgentDevice(UA_MACOS, { maxTouchPoints: 5 });
      assert.equal(rIpadTouch.deviceCategory, 'iPad');
      assert.equal(rIpadTouch.deviceType, 'Tablet');

      const rWin = parseUserAgentDevice(UA_WINDOWS);
      assert.equal(rWin.deviceCategory, 'Windows');
      assert.equal(rWin.deviceType, 'Desktop');
      assert.equal(rWin.browser, 'Microsoft Edge');

      const rMac = parseUserAgentDevice(UA_MACOS, { maxTouchPoints: 0 });
      assert.equal(rMac.deviceCategory, 'macOS');
      assert.equal(rMac.deviceType, 'Desktop');

      const rLinux = parseUserAgentDevice(UA_LINUX);
      assert.equal(rLinux.deviceCategory, 'Linux');
      assert.equal(rLinux.browser, 'Firefox');

      const rCrOS = parseUserAgentDevice(UA_CHROMEOS);
      assert.equal(rCrOS.deviceCategory, 'ChromeOS');

      const rOther = parseUserAgentDevice(UA_UNKNOWN);
      assert.equal(rOther.deviceCategory, 'Other');
    });

    // TEST 2: Scenario 1 — One account logs in on Android and Windows
    await test('2. Scenario 1: One user logs in on Android and Windows (2 devices, separate sessions)', async () => {
      const res1 = await api('/api/devices/session/login', {
        method: 'POST',
        userAgent: UA_ANDROID,
        body: {
          userId: 'usr-multi-1',
          userName: 'Aarav Sharma',
          userEmail: 'aarav@example.in',
          userRole: 'customer',
          device: { deviceId: deviceAndroidA, screenResolution: '412x915', timezone: 'Asia/Kolkata' },
        },
      });
      assert.equal(res1.status, 201);
      assert.equal(res1.data.device.deviceCategory, 'Android');
      assert.equal(res1.data.isNewDevice, true);
      userAAndroidSessionId = res1.data.session.sessionId;
      userAAndroidToken = res1.data.sessionToken;

      const res2 = await api('/api/devices/session/login', {
        method: 'POST',
        userAgent: UA_WINDOWS,
        body: {
          userId: 'usr-multi-1',
          userName: 'Aarav Sharma',
          userEmail: 'aarav@example.in',
          userRole: 'customer',
          device: { deviceId: deviceWindowsA, screenResolution: '1920x1080', timezone: 'Asia/Kolkata' },
        },
      });
      assert.equal(res2.status, 201);
      assert.equal(res2.data.device.deviceCategory, 'Windows');
      assert.equal(res2.data.isNewDevice, true);
      userAWindowsSessionId = res2.data.session.sessionId;
      userAWindowsToken = res2.data.sessionToken;

      const userDevs = await api('/api/admin/devices/user/usr-multi-1', { adminToken });
      assert.equal(userDevs.status, 200);
      assert.equal(userDevs.data.devices.length, 2, 'User should have 2 registered devices');

      const reg = await api('/api/admin/devices/registry', {
        method: 'POST',
        adminToken,
        body: { multipleDevicesOnly: true },
      });
      assert.equal(reg.status, 200);
      assert.ok(reg.data.stats.usersWithMultipleDevices >= 1);
    });

    // TEST 3: Scenario 2 — One Android device logs in with two different accounts sequentially
    await test('3. Scenario 2: One Android device used by User A -> Logout -> User B sequentially (NOT simultaneous)', async () => {
      const loginA = await api('/api/devices/session/login', {
        method: 'POST',
        userAgent: UA_ANDROID,
        body: {
          userId: 'usr-seq-a',
          userName: 'Fatima Khan',
          userEmail: 'fatima@example.in',
          userRole: 'customer',
          device: { deviceId: deviceSharedSeq },
        },
      });
      assert.equal(loginA.status, 201);

      const logoutA = await api('/api/devices/session/logout', {
        method: 'POST',
        deviceToken: loginA.data.sessionToken,
        body: { sessionId: loginA.data.session.sessionId, deviceId: deviceSharedSeq, userId: 'usr-seq-a' },
      });
      assert.equal(logoutA.status, 200);
      assert.equal(logoutA.data.closedSessionId, loginA.data.session.sessionId);

      const loginB = await api('/api/devices/session/login', {
        method: 'POST',
        userAgent: UA_ANDROID,
        body: {
          userId: 'usr-seq-b',
          userName: 'Imran Khan',
          userEmail: 'imran@example.in',
          userRole: 'customer',
          device: { deviceId: deviceSharedSeq },
        },
      });
      assert.equal(loginB.status, 201);
      assert.equal(loginB.data.switchedFromUserId, 'usr-seq-a');
      userBToken = loginB.data.sessionToken;

      const detail = await api(`/api/admin/devices/${deviceSharedSeq}`, { adminToken });
      assert.equal(detail.status, 200);
      assert.equal(detail.data.associatedUsers.length, 2, 'Both users linked to shared device');
      assert.equal(
        detail.data.risk.simultaneousUsersDetected,
        false,
        'Sequential logout->login must NOT be falsely classified as simultaneous'
      );
      assert.ok(
        detail.data.activityLogs.some((l: any) => l.eventType === 'account_switched'),
        'account_switched event should be logged'
      );
    });

    // TEST 4: Scenario 3 — Two accounts use same device simultaneously (flagged attention, NOT auto-blocked)
    await test('4. Scenario 3: Simultaneous active sessions by two users on one device (flagged, NOT auto-blocked)', async () => {
      const s1 = await api('/api/devices/session/login', {
        method: 'POST',
        userAgent: UA_IPHONE,
        body: {
          userId: 'usr-sim-1',
          userName: 'Priya Nair',
          userEmail: 'priya@example.in',
          userRole: 'customer',
          device: { deviceId: deviceSharedSimul },
        },
      });
      assert.equal(s1.status, 201);

      const s2 = await api('/api/devices/session/login', {
        method: 'POST',
        userAgent: UA_IPHONE,
        body: {
          userId: 'usr-sim-2',
          userName: 'Rohan Nair',
          userEmail: 'rohan@example.in',
          userRole: 'customer',
          device: { deviceId: deviceSharedSimul },
        },
      });
      assert.equal(s2.status, 201, 'Simultaneous shared device login must NOT auto-block');

      const detail = await api(`/api/admin/devices/${deviceSharedSimul}`, { adminToken });
      assert.equal(detail.status, 200);
      assert.equal(detail.data.risk.simultaneousUsersDetected, true);
      assert.equal(detail.data.risk.riskLevel, 'attention_required');
    });

    // TEST 5: Scenario 4 — User logs out and logs back in (reuses Device ID & increments totalLogins)
    await test('5. Scenario 4: Logout and re-login reuses persistent Device ID & increments login count', async () => {
      await api('/api/devices/session/logout', {
        method: 'POST',
        deviceToken: userAAndroidToken,
        body: { sessionId: userAAndroidSessionId, deviceId: deviceAndroidA, userId: 'usr-multi-1' },
      });

      const relogin = await api('/api/devices/session/login', {
        method: 'POST',
        userAgent: UA_ANDROID,
        body: {
          userId: 'usr-multi-1',
          userName: 'Aarav Sharma',
          userEmail: 'aarav@example.in',
          userRole: 'customer',
          device: { deviceId: deviceAndroidA },
        },
      });
      assert.equal(relogin.status, 201);
      assert.equal(relogin.data.isNewDevice, false);
      assert.equal(relogin.data.association.totalLogins, 2);
      userAAndroidSessionId = relogin.data.session.sessionId;
      userAAndroidToken = relogin.data.sessionToken;
    });

    // TEST 6: Scenario 5 & 6 — Storage cleared (new UUID) & Private browsing (ephemeral UUID)
    await test('6. Scenarios 5 & 6: Cleared storage & private browsing register fresh Device IDs cleanly', async () => {
      const clearedStorageId = crypto.randomUUID();
      const resCleared = await api('/api/devices/session/login', {
        method: 'POST',
        userAgent: UA_ANDROID,
        body: {
          userId: 'usr-multi-1',
          userName: 'Aarav Sharma',
          userEmail: 'aarav@example.in',
          userRole: 'customer',
          device: { deviceId: clearedStorageId },
        },
      });
      assert.equal(resCleared.status, 201);
      assert.equal(resCleared.data.isNewDevice, true);
      assert.equal(resCleared.data.device.deviceId, clearedStorageId);

      const privateDeviceId = crypto.randomUUID();
      const resPrivate = await api('/api/devices/session/login', {
        method: 'POST',
        userAgent: UA_MACOS,
        body: {
          userId: 'usr-private-1',
          userName: 'Incognito Shopper',
          userEmail: 'incog@example.in',
          userRole: 'customer',
          device: { deviceId: privateDeviceId, isPrivateOrEphemeral: true },
        },
      });
      assert.equal(resPrivate.status, 201);
      assert.equal(resPrivate.data.device.deviceCategory, 'macOS');
    });

    // TEST 7: Scenario 7 — Device session expires
    await test('7. Scenario 7: Expired session triggers session_expired log & 401 valid:false on heartbeat', async () => {
      const expRes = await api('/api/admin/devices/test/expire-session', {
        method: 'POST',
        adminToken,
        body: { sessionId: userAWindowsSessionId },
      });
      assert.equal(expRes.status, 200);

      const hb = await api('/api/devices/session/heartbeat', {
        method: 'POST',
        deviceToken: userAWindowsToken,
        body: { sessionId: userAWindowsSessionId, deviceId: deviceWindowsA },
      });
      assert.equal(hb.status, 401);
      assert.equal(hb.data.valid, false);
      assert.equal(hb.data.sessionStatus, 'expired');

      const detail = await api(`/api/admin/devices/${deviceWindowsA}`, { adminToken });
      assert.ok(
        detail.data.activityLogs.some((l: any) => l.eventType === 'session_expired'),
        'session_expired should be recorded in append-only activity logs'
      );
    });

    // TEST 8: Scenario 8 — Admin revokes session & deactivates/reactivates device
    await test('8. Scenario 8: Admin revokes session & deactivates device (blocks login until reactivated)', async () => {
      const rev = await api(`/api/admin/devices/sessions/${userAAndroidSessionId}/revoke`, {
        method: 'POST',
        adminToken,
        body: { reason: 'Suspicious location review' },
      });
      assert.equal(rev.status, 200);

      const hbAfterRevoke = await api('/api/devices/session/heartbeat', {
        method: 'POST',
        deviceToken: userAAndroidToken,
        body: { sessionId: userAAndroidSessionId, deviceId: deviceAndroidA },
      });
      assert.equal(hbAfterRevoke.status, 401);
      assert.equal(hbAfterRevoke.data.valid, false);
      assert.match(hbAfterRevoke.data.revocationReason, /Suspicious location review/);

      const deact = await api(`/api/admin/devices/${deviceAndroidA}/deactivate`, {
        method: 'POST',
        adminToken,
        body: { reason: 'Lost phone reported by customer' },
      });
      assert.equal(deact.status, 200);

      const blockedLogin = await api('/api/devices/session/login', {
        method: 'POST',
        userAgent: UA_ANDROID,
        body: {
          userId: 'usr-multi-1',
          userName: 'Aarav Sharma',
          userEmail: 'aarav@example.in',
          userRole: 'customer',
          device: { deviceId: deviceAndroidA },
        },
      });
      assert.equal(blockedLogin.status, 403);
      assert.equal(blockedLogin.data.code, 'DEVICE_DEACTIVATED');

      const react = await api(`/api/admin/devices/${deviceAndroidA}/reactivate`, {
        method: 'POST',
        adminToken,
      });
      assert.equal(react.status, 200);

      const allowedAgain = await api('/api/devices/session/login', {
        method: 'POST',
        userAgent: UA_ANDROID,
        body: {
          userId: 'usr-multi-1',
          userName: 'Aarav Sharma',
          userEmail: 'aarav@example.in',
          userRole: 'customer',
          device: { deviceId: deviceAndroidA },
        },
      });
      assert.equal(allowedAgain.status, 201);
      userAAndroidToken = allowedAgain.data.sessionToken;
      userAAndroidSessionId = allowedAgain.data.session.sessionId;
    });

    // TEST 9: Scenario 9 — Unauthorized cross-user access & non-admin access strictly denied
    await test('9. Scenario 9: Unauthorized cross-user My Devices access (403) & unauthenticated admin access (401)', async () => {
      // Unauthenticated /api/admin/devices/registry -> 401
      const noAdmin = await api('/api/admin/devices/registry', { method: 'POST', body: {} });
      assert.equal(noAdmin.status, 401);

      // Unauthenticated /api/devices/me -> 401
      const noUser = await api('/api/devices/me?userId=usr-multi-1');
      assert.equal(noUser.status, 401);

      // User B tries to read User A's devices -> 403 Forbidden
      const crossRead = await api('/api/devices/me?userId=usr-multi-1', {
        deviceToken: userBToken,
      });
      assert.equal(crossRead.status, 403);

      // User B tries to revoke User A's session -> 403 Forbidden
      const crossRevoke = await api(`/api/devices/me/sessions/${userAAndroidSessionId}/revoke`, {
        method: 'POST',
        deviceToken: userBToken,
        body: { userId: 'usr-seq-b' },
      });
      assert.equal(crossRevoke.status, 403);
    });

    // TEST 10: User Self-Service My Devices (strips IP addresses, revokes other devices, removes device)
    await test('10. User Self-Service My Devices strips IP addresses & supports Sign Out Other Devices', async () => {
      const myDevs = await api(
        `/api/devices/me?userId=usr-multi-1&currentDeviceId=${deviceAndroidA}`,
        { deviceToken: userAAndroidToken }
      );
      assert.equal(myDevs.status, 200);
      assert.ok(myDevs.data.devices.length >= 2);
      assert.equal(
        myDevs.data.devices[0].device.lastIpAddress,
        undefined,
        'User self-service view must NOT expose raw IP addresses'
      );

      const revokeOthers = await api('/api/devices/me/sessions/revoke-others', {
        method: 'POST',
        deviceToken: userAAndroidToken,
        body: { userId: 'usr-multi-1', keepSessionId: userAAndroidSessionId },
      });
      assert.equal(revokeOthers.status, 200);
      assert.ok(revokeOthers.data.revokedCount >= 1);
    });

    // TEST 11: Repeated failed logins trigger high_risk suspicious_activity & configurable risk config
    await test('11. Repeated failed logins trigger high_risk alert & configurable risk thresholds persist', async () => {
      const bruteDeviceId = crypto.randomUUID();
      for (let i = 0; i < 5; i += 1) {
        await api('/api/devices/events/failed-login', {
          method: 'POST',
          userAgent: UA_LINUX,
          body: {
            attemptedIdentifier: 'victim@example.in',
            reason: 'Incorrect password',
            device: { deviceId: bruteDeviceId },
          },
        });
      }

      const susp = await api('/api/admin/devices/suspicious', { adminToken });
      assert.equal(susp.status, 200);
      assert.ok(
        susp.data.activities.some(
          (ev: any) => ev.deviceId === bruteDeviceId && ev.riskLevel === 'high_risk'
        ),
        '5 failed logins must emit a high_risk suspicious_activity event'
      );

      const cfgRes = await api('/api/admin/devices/risk-config', {
        method: 'PUT',
        adminToken,
        body: {
          multiDeviceAttentionThreshold: 4,
          sharedDeviceAttentionThreshold: 3,
          activityLogRetentionDays: 120,
        },
      });
      assert.equal(cfgRes.status, 200);
      assert.equal(cfgRes.data.riskConfig.multiDeviceAttentionThreshold, 4);
      assert.equal(cfgRes.data.riskConfig.activityLogRetentionDays, 120);
    });

    console.log(`\nDevice Management E2E Summary: ${passed} passed, ${failed} failed.`);
    if (failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    serverProc.kill('SIGTERM');
    if (stderrBuf.trim()) {
      console.error('Server stderr:', stderrBuf.trim());
    }
  }
}

runTests().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
