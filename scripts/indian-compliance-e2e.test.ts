/**
 * JAVED ELECTRONICS — INDIAN LEGAL, PRIVACY & REGULATORY COMPLIANCE E2E TEST SUITE
 *
 * Tests 14 end-to-end compliance workflows against a live isolated Node 22 Express server.
 *
 * Run:
 *   npx tsx scripts/indian-compliance-e2e.test.ts
 */

import assert from 'assert';
import { spawn, ChildProcess } from 'child_process';

const TEST_PORT = 3096;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const TEST_ADMIN_PASSCODE = 'IndianComplianceE2E!2026';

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
      department: subject.department || 'storefront',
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
  console.log('  JAVED ELECTRONICS — INDIAN COMPLIANCE & DPDP E2E SUITE (14)');
  console.log('====================================================================\n');

  const serverProc: ChildProcess = spawn('node', ['server.ts', '--port', String(TEST_PORT)], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      LEGAL_TEST_ISOLATED: '1',
      COMPLIANCE_TEST_ISOLATED: '1',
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

    // Obtain Super Admin token
    const loginRes = await apiJson('POST', '/api/admin/auth/login', {
      passcode: TEST_ADMIN_PASSCODE,
    });
    assert.strictEqual(loginRes.status, 200, `Admin login failed: ${JSON.stringify(loginRes.data)}`);
    const superAdminToken = String(loginRes.data.token);

    const crmAgentToken = await issueRbacToken(superAdminToken, {
      userId: 'usr-crm-agent-comp-1',
      name: 'CRM Support Agent',
      email: 'crm.agent@javedelectronics.in',
      role: 'crm_agent',
      department: 'support',
    });

    // 1. Unauthenticated admin compliance routes blocked
    await runTest('1. Unauthenticated access to /api/admin/compliance/* returns 401', async () => {
      const r1 = await apiJson('GET', '/api/admin/compliance/profile');
      const r2 = await apiJson('GET', '/api/admin/compliance/grievances');
      const r3 = await apiJson('POST', '/api/admin/compliance/monitor/scan', {});
      assert.strictEqual(r1.status, 401);
      assert.strictEqual(r2.status, 401);
      assert.strictEqual(r3.status, 401);
    });

    // 2. Public profile never fabricates verified identity by default
    await runTest('2. Public compliance profile defaults to unverified (no fabricated owner info)', async () => {
      const res = await apiJson('GET', '/api/compliance/public-profile');
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.data.profile.isBusinessIdentityVerified, false);
      assert.strictEqual(res.data.profile.isGrievanceOfficerVerified, false);
      assert.strictEqual(res.data.profile.legalCounselReviewed, false);
      assert.strictEqual(res.data.profile.acknowledgmentSlaHours, 48);
      assert.strictEqual(res.data.profile.resolutionSlaDays, 30);
    });

    // 3. Published legal documents include Terms, Privacy, Refund, Shipping, and Cookie Policy
    await runTest('3. Published legal documents include all 5 Indian statutory policies including Cookie Policy', async () => {
      const res = await apiJson('GET', '/api/legal/documents/published');
      assert.strictEqual(res.status, 200);
      const types = new Set((res.data.documents || []).map((d: any) => d.documentType));
      for (const reqType of ['terms', 'privacy', 'refund', 'shipping', 'cookie']) {
        assert.ok(types.has(reqType), `Missing published legal document type: ${reqType}`);
      }
    });

    // 4. Cookie preferences save & fetch (reject_non_essential -> customize -> accept_all)
    await runTest('4. Cookie preferences persist consent action, version & timestamp', async () => {
      const visitorId = 'vis-e2e-cookie-001';
      const r1 = await apiJson('POST', '/api/compliance/cookies', {
        visitorId,
        analytics: false,
        functional: false,
        marketing: false,
        consentAction: 'reject_non_essential',
        policyVersion: '1.0',
      });
      assert.strictEqual(r1.status, 201);
      assert.strictEqual(r1.data.preference.essential, true);
      assert.strictEqual(r1.data.preference.marketing, false);

      const r2 = await apiJson('POST', '/api/compliance/cookies', {
        visitorId,
        analytics: true,
        functional: true,
        marketing: false,
        consentAction: 'customize',
        policyVersion: '1.0',
      });
      assert.strictEqual(r2.status, 201);
      assert.strictEqual(r2.data.preference.analytics, true);
      assert.strictEqual(r2.data.preference.marketing, false);

      const getRes = await apiJson('GET', `/api/compliance/cookies?visitorId=${visitorId}`);
      assert.strictEqual(getRes.status, 200);
      assert.strictEqual(getRes.data.preference.consentAction, 'customize');
      assert.strictEqual(getRes.data.preference.analytics, true);
    });

    // 5. Granular consent rejects unchecked boxes & supports DPDP withdrawal
    await runTest('5. Granular consent enforces explicit opt-in and supports 1-click DPDP withdrawal', async () => {
      const rejectRes = await apiJson('POST', '/api/compliance/consents', {
        userId: 'cust-e2e-dpdp-1',
        purpose: 'marketing_whatsapp',
        isMandatory: false,
        sourceForm: 'customer_registration_modal',
        explicitlyChecked: false,
      });
      assert.strictEqual(rejectRes.status, 400);

      const grantRes = await apiJson('POST', '/api/compliance/consents', {
        userId: 'cust-e2e-dpdp-1',
        purpose: 'marketing_whatsapp',
        isMandatory: false,
        sourceForm: 'customer_registration_modal',
        explicitlyChecked: true,
      });
      assert.strictEqual(grantRes.status, 201);
      assert.strictEqual(grantRes.data.consent.consentStatus, 'granted');

      const withdrawRes = await apiJson('POST', '/api/compliance/consents/withdraw', {
        consentId: grantRes.data.consent.id,
        userId: 'cust-e2e-dpdp-1',
        reason: 'Customer opted out in Privacy Portal',
      });
      assert.strictEqual(withdrawRes.status, 200);
      assert.strictEqual(withdrawRes.data.consent.consentStatus, 'withdrawn');
      assert.ok(withdrawRes.data.consent.withdrawnAt);
    });

    // 6. Consumer grievance creation, consent guard, recorded copy hash & masked tracking
    let createdGrievanceId = '';
    let createdTicketNumber = '';
    await runTest('6. Consumer grievance enforces consent, generates ticket + SLA + SHA-256 hash & masks public tracking PII', async () => {
      const noConsent = await apiJson('POST', '/api/compliance/grievances', {
        complainantName: 'Rohan Mehta',
        complainantPhone: '9820011223',
        category: 'refund_or_cancellation_delay',
        description: 'Refund pending beyond 5 working days for order JE-9910.',
        consentAccepted: false,
      });
      assert.strictEqual(noConsent.status, 400);

      const created = await apiJson('POST', '/api/compliance/grievances', {
        userId: 'cust-e2e-dpdp-1',
        complainantName: 'Rohan Mehta',
        complainantPhone: '9820011223',
        complainantEmail: 'rohan@example.com',
        orderOrServiceRef: 'JE-9910',
        category: 'refund_or_cancellation_delay',
        description: 'Refund pending beyond 5 working days for order JE-9910.',
        consentAccepted: true,
      });
      assert.strictEqual(created.status, 201);
      createdGrievanceId = created.data.complaint.id;
      createdTicketNumber = created.data.complaint.ticketNumber;
      assert.ok(createdTicketNumber.startsWith('GRV-'));
      assert.strictEqual(created.data.complaint.recordedCopyHash.length, 64);

      const tracked = await apiJson('GET', `/api/compliance/grievances/track/${createdTicketNumber}`);
      assert.strictEqual(tracked.status, 200);
      assert.notStrictEqual(tracked.data.complaint.complainantPhone, '9820011223');
      assert.ok(tracked.data.complaint.complainantPhone.includes('X') || tracked.data.complaint.complainantPhone.includes('*'));
    });

    // 7. Admin grievance workflow appends immutable history & sets acknowledgedAt
    await runTest('7. Admin grievance update records acknowledgment timestamp & appends status history', async () => {
      const upd = await apiJson(
        'PATCH',
        `/api/admin/compliance/grievances/${createdGrievanceId}`,
        {
          status: 'acknowledged',
          resolutionNotes: 'Acknowledged within 48h SLA; refund initiated via UPI.',
          note: 'Assigned to Grievance Desk',
        },
        superAdminToken
      );
      assert.strictEqual(upd.status, 200);
      assert.strictEqual(upd.data.complaint.status, 'acknowledged');
      assert.ok(upd.data.complaint.acknowledgedAt);
      assert.ok(upd.data.complaint.history.length >= 2);
    });

    // 8. DPDP data deletion request + admin anonymization automatically withdraws optional consents
    await runTest('8. DPDP erasure request anonymization auto-withdraws optional marketing consents & notes CGST 72-month retention', async () => {
      const optIn = await apiJson('POST', '/api/compliance/consents', {
        userId: 'cust-e2e-erase-2',
        purpose: 'marketing_email',
        isMandatory: false,
        sourceForm: 'customer_account_privacy_tab',
        explicitlyChecked: true,
      });
      assert.strictEqual(optIn.status, 201);

      const delReq = await apiJson('POST', '/api/compliance/data-deletion', {
        userId: 'cust-e2e-erase-2',
        userName: 'Ananya Verma',
        userPhone: '9820099887',
        userEmail: 'ananya@example.com',
        reason: 'Closing account under DPDP Section 12',
      });
      assert.strictEqual(delReq.status, 201);
      assert.ok(delReq.data.request.statutoryRetentionNote.includes('72 months'));

      const proc = await apiJson(
        'PATCH',
        `/api/admin/compliance/data-deletions/${delReq.data.request.id}`,
        { status: 'anonymized', adminNotes: 'Personal profile fields anonymized.' },
        superAdminToken
      );
      assert.strictEqual(proc.status, 200);
      assert.strictEqual(proc.data.request.status, 'anonymized');

      const afterConsents = await apiJson('GET', '/api/compliance/consents/me?userId=cust-e2e-erase-2');
      assert.strictEqual(afterConsents.status, 200);
      assert.strictEqual(afterConsents.data.consents[0].consentStatus, 'withdrawn');
    });

    // 9. Business Compliance Profile rejects false verification when required fields are blank
    await runTest('9. Admin compliance profile rejects marking verified while required fields are empty, then saves valid verified details', async () => {
      const bad = await apiJson(
        'PUT',
        '/api/admin/compliance/profile',
        { legalBusinessName: '', isBusinessIdentityVerified: true },
        superAdminToken
      );
      assert.strictEqual(bad.status, 400);

      const good = await apiJson(
        'PUT',
        '/api/admin/compliance/profile',
        {
          legalBusinessName: 'Javed Electronics Retail Enterprises',
          registeredAddress: 'Shop 4, Station Road, Nalasopara East, Palghar, MH 401209',
          supportEmail: 'support@javedelectronics.in',
          supportPhone: '+91 98392 77100',
          privacyContactEmail: 'privacy@javedelectronics.in',
          isBusinessIdentityVerified: true,
        },
        superAdminToken
      );
      assert.strictEqual(good.status, 200);
      assert.strictEqual(good.data.profile.isBusinessIdentityVerified, true);

      const logs = await apiJson('GET', '/api/admin/compliance/audit-logs?limit=20', undefined, superAdminToken);
      assert.strictEqual(logs.status, 200);
      assert.ok(logs.data.logs.some((l: any) => l.action === 'compliance.profile_updated'));
    });

    // 10. Automated Compliance Monitor refuses 100% / Verified badge while Grievance Officer or Counsel Review is unverified
    await runTest('10. Automated Compliance Monitor refuses verified badge while mandatory items remain open', async () => {
      const scan = await apiJson(
        'POST',
        '/api/admin/compliance/monitor/scan',
        {
          catalogMetrics: {
            totalProducts: 12,
            productsMissingCountryOfOrigin: 3,
            productsWithExternalStockImages: 2,
            productsMissingAltText: 4,
            productsWithRiskyClaims: 1,
          },
        },
        superAdminToken
      );
      assert.strictEqual(scan.status, 200);
      assert.strictEqual(scan.data.summary.canShowVerifiedBadge, false);
      assert.ok(scan.data.summary.criticalOpenCount >= 1);
      assert.ok(scan.data.summary.disclaimer.toLowerCase().includes('legal counsel'));
    });

    // 11. Claims & Image Copyright Scanner flags superlatives & stock image URLs
    await runTest('11. Claims & Image Copyright Scanner flags unsupported superlatives & unverified stock URLs', async () => {
      const scan = await apiJson(
        'POST',
        '/api/admin/compliance/scan-claims',
        {
          texts: [
            { label: 'Banner 1', text: "India's No. 1 electronics store with guaranteed lowest price!" },
            { label: 'Product Clean', text: '6.7-inch AMOLED display smartphone with 1-year OEM warranty.' },
          ],
          imageUrls: [
            { label: 'External Unsplash', url: 'https://images.unsplash.com/photo-1598327105666', license: 'unverified' },
            { label: 'Owned Local', url: '/uploads/product-front.jpg', license: 'owned' },
          ],
        },
        superAdminToken
      );
      assert.strictEqual(scan.status, 200);
      assert.ok(scan.data.claimWarnings.length >= 2);
      assert.strictEqual(scan.data.imageAudits.length, 1);
      assert.strictEqual(scan.data.imageAudits[0].label, 'External Unsplash');
      assert.strictEqual(scan.data.imageAudits[0].audit.riskLevel, 'warning');
    });

    // 12. Product review abuse report & admin retrieval
    await runTest('12. Customer review report saves & is visible in admin compliance review reports', async () => {
      const rep = await apiJson('POST', '/api/compliance/reviews/report', {
        reviewId: 'rev-test-901',
        productId: 'prod-1',
        reason: 'fake_or_unverified',
        details: 'Reviewer claims to have bought item before launch date.',
      });
      assert.strictEqual(rep.status, 201);

      const adminList = await apiJson('GET', '/api/admin/compliance/review-reports', undefined, superAdminToken);
      assert.strictEqual(adminList.status, 200);
      assert.ok(adminList.data.reports.some((r: any) => r.reviewId === 'rev-test-901'));
    });

    // 13. Third-party integrations registry
    await runTest('13. Third-party integrations registry returns documented providers & allows admin toggle', async () => {
      const pub = await apiJson('GET', '/api/compliance/integrations');
      assert.strictEqual(pub.status, 200);
      assert.ok(pub.data.integrations.length >= 8);

      const targetId = pub.data.integrations[0].id;
      const toggled = await apiJson(
        'PATCH',
        `/api/admin/compliance/integrations/${targetId}`,
        { consentRequired: true },
        superAdminToken
      );
      assert.strictEqual(toggled.status, 200);
      assert.strictEqual(toggled.data.integration.consentRequired, true);
    });

    // 14. RBAC isolation for compliance configuration
    await runTest('14. RBAC blocks crm_agent from modifying business compliance profile (403)', async () => {
      const forbidden = await apiJson(
        'PUT',
        '/api/admin/compliance/profile',
        { legalBusinessName: 'Unauthorized Tamper' },
        crmAgentToken
      );
      assert.strictEqual(forbidden.status, 403);
    });
  } finally {
    serverProc.kill('SIGTERM');
  }

  console.log('\n====================================================================');
  console.log(`  INDIAN COMPLIANCE E2E RESULT: ${passed} passed, ${failed} failed`);
  console.log('====================================================================\n');
  if (failed > 0) {
    if (stderrBuf) console.error('Server stderr:\n', stderrBuf);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
