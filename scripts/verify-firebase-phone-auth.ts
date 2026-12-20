import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jemart-firebase-phone-test-'));
process.env.RUNTIME_DATA_DIR = tempDir;

const {
  normalizeToE164,
  extractIndian10Digits,
  phoneNumbersMatch,
  issuePhoneVerificationProofToken,
  verifyPhoneVerificationProofToken,
  verifyFirebasePhoneIdToken,
  getConfiguredFirebaseProjectId,
} = await import('../src/server/firebasePhoneVerifyService.ts');

const { employeeOnboardingService } = await import('../src/server/employeeOnboardingService.ts');

function runTests() {
  let passed = 0;

  // 1. Project ID loads cleanly from firebase-applet-config.json
  const projectId = getConfiguredFirebaseProjectId();
  assert.ok(projectId.length > 0, 'Expected firebase projectId to be loaded');
  passed++;

  // 2. E.164 normalization & matching
  assert.equal(normalizeToE164('9839012345'), '+919839012345');
  assert.equal(normalizeToE164('+91 98390 12345'), '+919839012345');
  assert.equal(extractIndian10Digits('+919839012345'), '9839012345');
  assert.equal(phoneNumbersMatch('9839012345', '+919839012345'), true);
  assert.equal(phoneNumbersMatch('+19839012345', '+919839012345'), false);
  passed++;

  // 3. Server HMAC phone verification proof token validation
  const issued = issuePhoneVerificationProofToken({
    firebaseUid: 'fb-uid-123',
    phoneNumberE164: '+919820123456',
    purpose: 'employee_registration',
  });
  const okCheck = verifyPhoneVerificationProofToken(
    issued.token,
    '9820123456',
    ['employee_registration']
  );
  assert.equal(okCheck.ok, true);

  // Tampered signature rejected
  const tamperedToken = `${issued.token.slice(0, -3)}xxx`;
  assert.equal(verifyPhoneVerificationProofToken(tamperedToken, '9820123456').ok, false);

  // Wrong mobile rejected
  assert.equal(verifyPhoneVerificationProofToken(issued.token, '9999999999').ok, false);

  // Wrong purpose rejected
  assert.equal(
    verifyPhoneVerificationProofToken(issued.token, '9820123456', ['customer_login']).ok,
    false
  );
  passed++;

  // 4. Employee registration accepts valid firebasePhoneProofToken and marks mobileVerified=true
  employeeOnboardingService.resetCacheForTests();
  const regOk = employeeOnboardingService.registerOperationalEmployee({
    fullName: 'Aarav Mehta',
    mobileNumber: '9820123456',
    firebasePhoneProofToken: issued.token,
    email: 'aarav.mehta@jemart.co.in',
    password: 'StrongPassword#2026',
    residentialAddress: 'Flat 302, Sunrise Towers, Vasai West',
    companyEntity: 'Javed Electronics Retail Pvt Ltd',
    requestedCity: 'Mumbai / Palghar',
    requestedZone: 'Vasai West',
  });
  assert.equal(regOk.ok, true);
  if (regOk.ok) {
    assert.equal(regOk.employee.mobileVerified, true);
    assert.equal(regOk.employee.accountApprovalStatus, 'pending_hr_approval');
    assert.equal(regOk.employee.officialRoleId, undefined);
  }
  passed++;

  // 5. Tampered proof token blocks registration
  const regTampered = employeeOnboardingService.registerOperationalEmployee({
    fullName: 'Tampered Applicant',
    mobileNumber: '9820123999',
    firebasePhoneProofToken: issued.token, // belongs to 9820123456, not 9820123999!
    email: 'tampered@jemart.co.in',
    password: 'StrongPassword#2026',
    residentialAddress: 'Room 12, Test Road',
    companyEntity: 'Javed Electronics Retail Pvt Ltd',
    requestedCity: 'Mumbai',
    requestedZone: 'Zone A',
  });
  assert.equal(regTampered.ok, false);
  if (!regTampered.ok) {
    assert.equal(regTampered.status, 403);
  }
  passed++;

  // 6. Verified phone operational login enforces HR approval gate
  const blockedLogin = employeeOnboardingService.authenticateOperationalEmployeeByVerifiedPhone({
    mobileNumber: '9820123456',
  });
  assert.equal(blockedLogin.ok, false);
  if (!blockedLogin.ok) {
    assert.equal(blockedLogin.status, 403);
    assert.equal(blockedLogin.code, 'ACCOUNT_NOT_APPROVED');
  }

  // Seeded approved employee (9820411220) passes verified phone login
  const approvedLogin = employeeOnboardingService.authenticateOperationalEmployeeByVerifiedPhone({
    mobileNumber: '9820411220',
  });
  assert.equal(approvedLogin.ok, true);
  if (approvedLogin.ok) {
    assert.equal(approvedLogin.employee.officialRoleId, 'store_manager');
  }
  passed++;

  return passed;
}

const syncPassed = runTests();

// 7. Async test: invalid/empty Firebase ID token is rejected cleanly
const emptyRes = await verifyFirebasePhoneIdToken({
  idToken: '',
  purpose: 'customer_login',
});
assert.equal(emptyRes.ok, false);
assert.equal(emptyRes.status, 400);

const bogusRes = await verifyFirebasePhoneIdToken({
  idToken: 'not-a-valid-jwt',
  purpose: 'customer_login',
});
assert.equal(bogusRes.ok, false);
assert.equal(bogusRes.status, 401);

fs.rmSync(tempDir, { recursive: true, force: true });
console.log(`Firebase Phone Auth verification suite passed (${syncPassed + 1}/${syncPassed + 1} checks).`);
