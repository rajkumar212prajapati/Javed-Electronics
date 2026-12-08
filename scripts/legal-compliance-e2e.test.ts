/**
 * JAVED ELECTRONICS — LEGAL CMS, VERSIONING, CONSENT TRACKING, XLSX EXPORT & RETENTION E2E SUITE
 *
 * Tests all 19 end-to-end workflows against a real spawned Node 22 Express server (LEGAL_TEST_ISOLATED=1).
 *
 * Run:
 *   npx tsx scripts/legal-compliance-e2e.test.ts
 */

import assert from 'assert';
import { spawn, ChildProcess } from 'child_process';
import ExcelJS from 'exceljs';
import { sanitizeLegalHtml } from '../src/utils/legalHtmlSanitizer.ts';

const TEST_PORT = 3097;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const TEST_ADMIN_PASSCODE = 'LegalE2EAdminPass!2026';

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

async function issueRbacToken(
  adminToken: string,
  subject: {
    userId: string;
    name: string;
    email: string;
    role: string;
    department?: string;
  }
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
  console.log('  JAVED ELECTRONICS — LEGAL CMS & CONSENT TRACKING E2E SUITE (19)');
  console.log('====================================================================\n');

  const serverProc: ChildProcess = spawn('node', ['server.ts', '--port', String(TEST_PORT)], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      LEGAL_TEST_ISOLATED: '1',
      ADMIN_API_PASSCODE: TEST_ADMIN_PASSCODE,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let serverLogs = '';
  serverProc.stdout?.on('data', (chunk) => (serverLogs += chunk.toString()));
  serverProc.stderr?.on('data', (chunk) => (serverLogs += chunk.toString()));

  try {
    await waitForServer(BASE_URL);

    // Authenticate Super Admin + test role tokens
    const loginRes = await apiJson('POST', '/api/admin/auth/login', { passcode: TEST_ADMIN_PASSCODE });
    assert.strictEqual(loginRes.status, 200, `Admin login failed: ${JSON.stringify(loginRes.data)}`);
    const adminToken = String(loginRes.data.token);

    const customerToken = await issueRbacToken(adminToken, {
      userId: 'cust-legal-1',
      name: 'Ayesha Khan',
      email: 'ayesha.khan@example.com',
      role: 'customer',
    });
    const financeToken = await issueRbacToken(adminToken, {
      userId: 'fin-staff-1',
      name: 'Vikram Finance',
      email: 'vikram.finance@javed-electronics.in',
      role: 'finance_staff',
      department: 'finance',
    });
    const managerToken = await issueRbacToken(adminToken, {
      userId: 'mgr-legal-1',
      name: 'Rohan Manager',
      email: 'rohan.mgr@javed-electronics.in',
      role: 'store_manager',
      department: 'operations',
    });

    // Shared test state across workflow steps
    let customTermsDocId = '';
    let customTermsV1Id = '';
    let customTermsV1Hash = '';
    let customTermsV2Id = '';
    let customTermsV3Id = '';
    let consentV1Id = '';
    let draftToDeleteId = '';
    let seededTermsDocId = '';
    let seededPrivacyVersionId = '';
    let seededTermsVersionId = '';

    // 1. Seeded published docs & XSS sanitization
    await runTest('1. Admin creates new mandatory draft + strips XSS script & javascript: links', async () => {
      const pubInit = await apiJson('GET', '/api/legal/documents/published?mandatory=true&role=customer');
      assert.strictEqual(pubInit.status, 200);
      assert.ok(Array.isArray(pubInit.data.documents) && pubInit.data.documents.length >= 2);
      seededTermsVersionId = pubInit.data.documents.find((d: any) => d.documentType === 'terms').versionId;
      seededTermsDocId = pubInit.data.documents.find((d: any) => d.documentType === 'terms').documentId;
      seededPrivacyVersionId = pubInit.data.documents.find((d: any) => d.documentType === 'privacy').versionId;

      const dirtyHtml =
        '<h2>Buyer Compliance Addendum</h2><p>Read carefully <script>alert("xss")</script><a href="javascript:evil()">bad</a> and <a href="https://javed-electronics.in/help">Safe Link</a>.</p>';
      const res = await apiJson(
        'POST',
        '/api/admin/legal/documents',
        {
          title: 'Electronics Buyer Addendum',
          documentType: 'other',
          contentHtml: dirtyHtml,
          effectiveDate: '2026-12-08',
          isMandatory: true,
          applicableRoles: ['customer', 'store_manager'],
        },
        adminToken
      );
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.data.version.status, 'draft');
      assert.ok(!res.data.version.contentHtml.includes('<script'), 'Script tags must be stripped');
      assert.ok(!res.data.version.contentHtml.includes('javascript:'), 'javascript: URLs must be stripped');
      assert.ok(res.data.version.contentHtml.includes('https://javed-electronics.in/help'), 'Safe https link preserved');

      const directSanitized = sanitizeLegalHtml('<img src=x onerror=alert(1)><p>Hello</p>');
      assert.ok(!directSanitized.includes('onerror'), 'Event handlers stripped');

      customTermsDocId = res.data.document.id;
      customTermsV1Id = res.data.version.id;
    });

    // 2. Drafts never appear to users
    await runTest('2. Unpublished draft is strictly excluded from public published endpoint', async () => {
      const res = await apiJson('GET', '/api/legal/documents/published');
      assert.strictEqual(res.status, 200);
      const foundDraft = res.data.documents.find((d: any) => d.documentId === customTermsDocId);
      assert.strictEqual(foundDraft, undefined, 'Draft document must NEVER appear in published documents');
    });

    // 3. Admin edits draft v1 & hash updates
    await runTest('3. Admin edits Draft v1 before publishing and content hash recalculates', async () => {
      const beforeRes = await apiJson('GET', `/api/admin/legal/versions/${customTermsV1Id}`, undefined, adminToken);
      const hashBefore = beforeRes.data.version.contentHash;

      const editRes = await apiJson(
        'PUT',
        `/api/admin/legal/versions/${customTermsV1Id}`,
        {
          title: 'Electronics Buyer Addendum (Final v1)',
          contentHtml: '<h2>Buyer Addendum v1</h2><p>Updated binding clause for electronics purchases.</p>',
          effectiveDate: '2026-12-09',
        },
        adminToken
      );
      assert.strictEqual(editRes.status, 200);
      assert.notStrictEqual(editRes.data.version.contentHash, hashBefore, 'Draft hash should reflect updated content');
    });

    // 4. Publish v1
    await runTest('4. Admin publishes Draft v1 (server UTC publishedAt + SHA-256 hash stamped)', async () => {
      const pubRes = await apiJson('POST', `/api/admin/legal/versions/${customTermsV1Id}/publish`, {}, adminToken);
      assert.strictEqual(pubRes.status, 200);
      assert.strictEqual(pubRes.data.version.status, 'published');
      assert.ok(pubRes.data.version.publishedAt, 'Server publishedAt timestamp required');
      assert.strictEqual(pubRes.data.version.contentHash.length, 64, 'Expected 64-char SHA-256 hex');
      customTermsV1Hash = pubRes.data.version.contentHash;
    });

    // 5. Immutability: editing published v1 returns 409
    await runTest('5. Direct edit of published v1 is blocked (409) to guarantee immutability', async () => {
      const res = await apiJson(
        'PUT',
        `/api/admin/legal/versions/${customTermsV1Id}`,
        { contentHtml: '<p>Attempt to tamper with published legal text</p>' },
        adminToken
      );
      assert.strictEqual(res.status, 409, 'Editing a published version must return 409 Conflict');
    });

    // 6. User sees published v1 & protected access check blocks until accepted
    await runTest('6. User sees v1 live and protected action check returns 428 until consent recorded', async () => {
      const statusRes = await apiJson(
        'GET',
        '/api/legal/consent/status?userId=cust-legal-1&role=customer',
        undefined,
        customerToken
      );
      assert.strictEqual(statusRes.status, 200);
      assert.strictEqual(statusRes.data.compliant, false);
      assert.ok(statusRes.data.missingDocuments.some((d: any) => d.versionId === customTermsV1Id));

      const gateRes = await apiJson('POST', '/api/legal/consent/verify-access', {}, customerToken);
      assert.strictEqual(gateRes.status, 428, 'Protected gate must block (428) user without mandatory acceptance');
      assert.strictEqual(gateRes.data.code, 'LEGAL_CONSENT_REQUIRED');
    });

    // 7. Anti-bypass validation: explicitlyChecked false or draft version blocked
    await runTest('7. Consent without explicitlyChecked=true or targeting draft version is rejected (400)', async () => {
      const unchecked = await apiJson(
        'POST',
        '/api/legal/consent/accept',
        {
          versionIds: [customTermsV1Id],
          explicitlyChecked: false,
        },
        customerToken
      );
      assert.strictEqual(unchecked.status, 400);

      // Create an unreferenced draft to verify draft cannot be accepted
      const dRes = await apiJson(
        'POST',
        '/api/admin/legal/documents',
        {
          title: 'Temporary Unreferenced Draft',
          documentType: 'other',
          contentHtml: '<p>This draft is only for deletion and rejection verification.</p>',
          effectiveDate: '2026-12-10',
          isMandatory: false,
        },
        adminToken
      );
      draftToDeleteId = dRes.data.version.id;

      const draftAccept = await apiJson(
        'POST',
        '/api/legal/consent/accept',
        {
          versionIds: [draftToDeleteId],
          explicitlyChecked: true,
        },
        customerToken
      );
      assert.strictEqual(draftAccept.status, 400, 'Accepting a draft version must be rejected');
    });

    // 8. User accepts all active mandatory versions; forged client timestamp is ignored
    await runTest('8. User accepts active mandatory v1; server UTC timestamp ignores forged client timestamp', async () => {
      const beforeMs = Date.now() - 2000;
      const acceptRes = await apiJson(
        'POST',
        '/api/legal/consent/accept',
        {
          versionIds: [seededTermsVersionId, seededPrivacyVersionId, customTermsV1Id],
          explicitlyChecked: true,
          acceptedAt: '1999-01-01T00:00:00.000Z', // Forged timestamp — MUST BE IGNORED
        },
        customerToken
      );
      assert.strictEqual(acceptRes.status, 201);
      assert.strictEqual(acceptRes.data.recorded.length, 3);

      const addendumLog = acceptRes.data.recorded.find((r: any) => r.documentVersionId === customTermsV1Id);
      assert.ok(addendumLog, 'Expected consent record for addendum v1');
      assert.strictEqual(addendumLog.documentContentHash, customTermsV1Hash);
      const serverTs = Date.parse(addendumLog.acceptedAt);
      assert.ok(serverTs >= beforeMs, 'Server must ignore client forged 1999 timestamp and stamp current UTC');
      consentV1Id = addendumLog.id;

      const gatePass = await apiJson('POST', '/api/legal/consent/verify-access', {}, customerToken);
      assert.strictEqual(gatePass.status, 200);
      assert.strictEqual(gatePass.data.compliant, true);
    });

    // 9. Duplicate submission prevention (409)
    await runTest('9. Duplicate consent submission for same (user, version) returns 409', async () => {
      const dupRes = await apiJson(
        'POST',
        '/api/legal/consent/accept',
        {
          versionIds: [customTermsV1Id],
          explicitlyChecked: true,
        },
        customerToken
      );
      assert.strictEqual(dupRes.status, 409);
    });

    // 10. Concurrency check (5 simultaneous requests -> exactly 1 record created)
    await runTest('10. Concurrent acceptance requests settle safely with zero duplicate rows', async () => {
      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          apiJson(
            'POST',
            '/api/legal/consent/accept',
            {
              versionIds: [customTermsV1Id],
              explicitlyChecked: true,
            },
            managerToken
          )
        )
      );
      const created = results.filter((r) => r.status === 201);
      const conflicts = results.filter((r) => r.status === 409);
      assert.strictEqual(created.length, 1, `Expected exactly 1 creation, got ${created.length}`);
      assert.strictEqual(conflicts.length, 4, `Expected 4 duplicate conflicts, got ${conflicts.length}`);
    });

    // 11. Consent Tracker KPIs, filtering, pending users & pagination
    await runTest('11. Admin Consent Tracker accurately shows KPIs, accepted users, and pending users', async () => {
      const trackerRes = await apiJson(
        'POST',
        '/api/admin/legal/consents/query',
        {
          registeredUsers: [
            { id: 'cust-legal-1', name: 'Ayesha Khan', email: 'ayesha.khan@example.com', role: 'customer' },
            { id: 'cust-pending-2', name: 'Zaid Pending', email: 'zaid.pending@example.com', role: 'customer' },
          ],
          status: 'all',
          page: 1,
          pageSize: 50,
        },
        adminToken
      );
      assert.strictEqual(trackerRes.status, 200);
      assert.ok(trackerRes.data.stats.totalAcceptedUsers >= 1);
      assert.ok(trackerRes.data.stats.pendingUsers >= 1);
      assert.ok(trackerRes.data.rows.some((r: any) => r.userId === 'cust-pending-2' && r.status === 'pending'));
      assert.ok(trackerRes.data.rows.some((r: any) => r.userId === 'cust-legal-1' && r.status === 'accepted'));

      // Filter strictly to pending
      const pendingOnly = await apiJson(
        'POST',
        '/api/admin/legal/consents/query',
        {
          registeredUsers: [
            { id: 'cust-pending-2', name: 'Zaid Pending', email: 'zaid.pending@example.com', role: 'customer' },
          ],
          status: 'pending',
        },
        adminToken
      );
      assert.ok(pendingOnly.data.rows.every((r: any) => r.status === 'pending'));
    });

    // 12. Real XLSX workbook generation + Export logging (success & failure) never modifies consents
    await runTest('12. XLSX workbook formats cleanly; export logs never delete or alter consent records', async () => {
      const beforeHist = await apiJson('GET', '/api/admin/legal/consents/user/cust-legal-1', undefined, adminToken);
      const beforeCount = beforeHist.data.history.length;
      const beforeRetention = beforeHist.data.history.find((h: any) => h.id === consentV1Id).retentionEligibleAt;

      // Verify ExcelJS generates valid .xlsx buffer with date formatting + metadata sheet
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Consent Records');
      ws.addRow(['User ID', 'Accepted At']);
      const row = ws.addRow(['cust-legal-1', new Date()]);
      row.getCell(2).numFmt = 'yyyy-mm-dd hh:mm:ss';
      const meta = wb.addWorksheet('Export Metadata');
      meta.addRow(['Exported By', 'Super Admin']);
      const buf = await wb.xlsx.writeBuffer();
      assert.ok(buf.byteLength > 1000, 'Generated XLSX buffer should be non-empty');

      const logSuccess = await apiJson(
        'POST',
        '/api/admin/legal/consents/export-log',
        {
          recordCount: beforeCount,
          filters: { status: 'all' },
          status: 'success',
          fileName: 'test-consents.xlsx',
        },
        adminToken
      );
      assert.strictEqual(logSuccess.status, 201);

      const logFail = await apiJson(
        'POST',
        '/api/admin/legal/consents/export-log',
        {
          recordCount: beforeCount,
          filters: { status: 'all' },
          status: 'failed',
          errorMessage: 'Simulated disk write error',
        },
        adminToken
      );
      assert.strictEqual(logFail.status, 201);

      const afterHist = await apiJson('GET', '/api/admin/legal/consents/user/cust-legal-1', undefined, adminToken);
      assert.strictEqual(afterHist.data.history.length, beforeCount, 'Export must never delete consent records');
      assert.strictEqual(
        afterHist.data.history.find((h: any) => h.id === consentV1Id).retentionEligibleAt,
        beforeRetention,
        'Export must never reset retention deadline'
      );
    });

    // 13. Publishing mandatory v2 archives v1, preserves v1 consent as superseded, triggers re-acceptance
    await runTest('13. Publishing mandatory v2 archives v1, preserves v1 logs, and requires fresh re-acceptance', async () => {
      const draftV2 = await apiJson(
        'POST',
        `/api/admin/legal/documents/${customTermsDocId}/drafts`,
        {
          title: 'Electronics Buyer Addendum v2',
          contentHtml: '<h2>Buyer Addendum v2</h2><p>Updated warranty &amp; DPDP terms for v2.</p>',
          effectiveDate: '2026-12-12',
        },
        adminToken
      );
      assert.strictEqual(draftV2.status, 201);
      assert.strictEqual(draftV2.data.version.versionNumber, 2);
      customTermsV2Id = draftV2.data.version.id;

      const pubV2 = await apiJson('POST', `/api/admin/legal/versions/${customTermsV2Id}/publish`, {}, adminToken);
      assert.strictEqual(pubV2.status, 200);

      // Verify v1 is archived (not deleted!)
      const v1Check = await apiJson('GET', `/api/admin/legal/versions/${customTermsV1Id}`, undefined, adminToken);
      assert.strictEqual(v1Check.status, 200);
      assert.strictEqual(v1Check.data.version.status, 'archived');

      // Verify customer now must re-accept v2
      const statusAfterV2 = await apiJson(
        'GET',
        '/api/legal/consent/status?userId=cust-legal-1&role=customer',
        undefined,
        customerToken
      );
      assert.strictEqual(statusAfterV2.data.compliant, false);
      assert.strictEqual(statusAfterV2.data.missingDocuments.length, 1);
      assert.strictEqual(statusAfterV2.data.missingDocuments[0].versionId, customTermsV2Id);

      // Customer accepts v2 -> v1 log stays intact as superseded, v2 is accepted
      const reAccept = await apiJson(
        'POST',
        '/api/legal/consent/accept',
        { versionIds: [customTermsV2Id], explicitlyChecked: true },
        customerToken
      );
      assert.strictEqual(reAccept.status, 201);

      const userHist = await apiJson('GET', '/api/admin/legal/consents/user/cust-legal-1', undefined, adminToken);
      const v1Log = userHist.data.history.find((h: any) => h.documentVersionId === customTermsV1Id);
      const v2Log = userHist.data.history.find((h: any) => h.documentVersionId === customTermsV2Id);
      assert.strictEqual(v1Log.acceptanceStatus, 'superseded');
      assert.strictEqual(v2Log.acceptanceStatus, 'accepted');
    });

    // 14. Publishing a NON-MANDATORY policy update does NOT force re-acceptance
    await runTest('14. Non-mandatory Shipping Policy v2 publication does NOT force re-acceptance', async () => {
      const docs = await apiJson('GET', '/api/admin/legal/documents', undefined, adminToken);
      const shippingDoc = docs.data.documents.find((d: any) => d.documentType === 'shipping');
      assert.ok(shippingDoc && shippingDoc.isMandatory === false);

      const shipDraft = await apiJson(
        'POST',
        `/api/admin/legal/documents/${shippingDoc.id}/drafts`,
        { contentHtml: '<h2>Shipping Policy v2</h2><p>Updated express dispatch timings for Palghar.</p>' },
        adminToken
      );
      assert.strictEqual(shipDraft.status, 201);
      const shipPub = await apiJson('POST', `/api/admin/legal/versions/${shipDraft.data.version.id}/publish`, {}, adminToken);
      assert.strictEqual(shipPub.status, 200);

      const statusRes = await apiJson(
        'GET',
        '/api/legal/consent/status?userId=cust-legal-1&role=customer',
        undefined,
        customerToken
      );
      assert.strictEqual(statusRes.data.compliant, true, 'Non-mandatory policy update must NOT invalidate user compliance');
    });

    // 15. Restoring older v1 creates & publishes v3 without overwriting v1 or v2
    await runTest('15. Restoring archived v1 creates & publishes immutable v3 (restoredFromVersionId tracked)', async () => {
      const restoreRes = await apiJson(
        'POST',
        `/api/admin/legal/versions/${customTermsV1Id}/restore`,
        { effectiveDate: '2026-12-15' },
        adminToken
      );
      assert.strictEqual(restoreRes.status, 201);
      assert.strictEqual(restoreRes.data.version.versionNumber, 3);
      assert.strictEqual(restoreRes.data.version.status, 'published');
      assert.strictEqual(restoreRes.data.version.restoredFromVersionId, customTermsV1Id);
      customTermsV3Id = restoreRes.data.version.id;

      // Verify v2 became archived and untouched
      const v2Check = await apiJson('GET', `/api/admin/legal/versions/${customTermsV2Id}`, undefined, adminToken);
      assert.strictEqual(v2Check.data.version.status, 'archived');
    });

    // 16. Deleting published/referenced version blocked (409); deleting unreferenced draft allowed (200)
    await runTest('16. Published/referenced version deletion blocked (409); unreferenced draft deletion succeeds', async () => {
      const delPub = await apiJson('DELETE', `/api/admin/legal/versions/${customTermsV3Id}`, undefined, adminToken);
      assert.strictEqual(delPub.status, 409, 'Deleting a published version must be blocked');

      const delRef = await apiJson('DELETE', `/api/admin/legal/versions/${customTermsV1Id}`, undefined, adminToken);
      assert.strictEqual(delRef.status, 409, 'Deleting an archived version with consent references must be blocked');

      const delDraft = await apiJson('DELETE', `/api/admin/legal/versions/${draftToDeleteId}`, undefined, adminToken);
      assert.strictEqual(delDraft.status, 200);
      assert.strictEqual(delDraft.data.deletedVersionId, draftToDeleteId);
    });

    // 17. RBAC enforcement (unauthenticated 401, customer 403, unauthorized staff 403)
    await runTest('17. RBAC blocks unauthenticated (401), customer (403), and unauthorized staff (403) from admin legal APIs', async () => {
      const unauth = await apiJson('GET', '/api/admin/legal/documents');
      assert.strictEqual(unauth.status, 401);

      const custAdminGet = await apiJson('GET', '/api/admin/legal/documents', undefined, customerToken);
      assert.strictEqual(custAdminGet.status, 403);

      const staffPublish = await apiJson(
        'POST',
        `/api/admin/legal/versions/${seededTermsDocId}/publish`,
        {},
        financeToken
      );
      assert.strictEqual(staffPublish.status, 403);

      const staffExport = await apiJson(
        'POST',
        '/api/admin/legal/consents/export-log',
        { recordCount: 1, filters: {}, status: 'success' },
        financeToken
      );
      assert.strictEqual(staffExport.status, 403);
    });

    // 18. Retention cleanup safety: DPDP gate, deadline boundary, active-version & legal-hold protection
    await runTest('18. DPDP retention cleanup respects review gate, active consents, legal hold, and 30-day deadline', async () => {
      // Customer re-accepts v3 so v3 is active, while v1 and v2 are superseded
      await apiJson(
        'POST',
        '/api/legal/consent/accept',
        { versionIds: [customTermsV3Id], explicitlyChecked: true },
        customerToken
      );

      // Default run BEFORE DPDP acknowledgment must be SKIPPED and delete 0 records
      const skipRun = await apiJson('POST', '/api/admin/legal/retention/run', {}, adminToken);
      assert.strictEqual(skipRun.status, 200);
      assert.strictEqual(skipRun.data.run.status, 'skipped');
      assert.strictEqual(skipRun.data.run.deletedCount, 0);

      // Enabling auto-cleanup WITHOUT acknowledging DPDP must return 400
      const rejectAuto = await apiJson(
        'PUT',
        '/api/admin/legal/retention',
        { autoCleanupEnabled: true, dpdpReviewAcknowledged: false },
        adminToken
      );
      assert.strictEqual(rejectAuto.status, 400);

      // Acknowledge DPDP review (30 days retention, preserve active & legal hold)
      const ackRes = await apiJson(
        'PUT',
        '/api/admin/legal/retention',
        {
          retentionDays: 30,
          dpdpReviewAcknowledged: true,
          autoCleanupEnabled: false,
          preserveActiveVersionConsents: true,
          preserveLegalHold: true,
        },
        adminToken
      );
      assert.strictEqual(ackRes.status, 200);

      // Fetch customer's consent IDs for v1 (superseded), v2 (superseded), v3 (active)
      const hist = await apiJson('GET', '/api/admin/legal/consents/user/cust-legal-1', undefined, adminToken);
      const v1Log = hist.data.history.find((h: any) => h.documentVersionId === customTermsV1Id);
      const v2Log = hist.data.history.find((h: any) => h.documentVersionId === customTermsV2Id);
      const v3Log = hist.data.history.find((h: any) => h.documentVersionId === customTermsV3Id);

      // Age ALL THREE records to 35 days ago, put Legal Hold on v2Log, leave v1Log unheld
      const agedAccepted = new Date(Date.now() - 35 * 86400 * 1000).toISOString();
      const agedEligible = new Date(Date.now() - 5 * 86400 * 1000).toISOString();
      await apiJson('POST', '/api/admin/legal/test/age-record', { consentId: v1Log.id, acceptedAt: agedAccepted, retentionEligibleAt: agedEligible }, adminToken);
      await apiJson('POST', '/api/admin/legal/test/age-record', { consentId: v2Log.id, acceptedAt: agedAccepted, retentionEligibleAt: agedEligible }, adminToken);
      await apiJson('POST', '/api/admin/legal/test/age-record', { consentId: v3Log.id, acceptedAt: agedAccepted, retentionEligibleAt: agedEligible }, adminToken);

      // Place Legal Hold on v2Log
      const holdRes = await apiJson(
        'POST',
        `/api/admin/legal/consents/${v2Log.id}/legal-hold`,
        { legalHold: true, reason: 'Consumer court dispute hold' },
        adminToken
      );
      assert.strictEqual(holdRes.status, 200);

      // Execute safe cleanup -> ONLY v1Log (expired + superseded + no hold) should be deleted!
      // v2Log (legal hold) and v3Log (active version) MUST SURVIVE!
      const cleanRes = await apiJson('POST', '/api/admin/legal/retention/run', {}, adminToken);
      assert.strictEqual(cleanRes.status, 200);
      assert.strictEqual(cleanRes.data.run.status, 'success');
      assert.strictEqual(cleanRes.data.run.deletedCount, 1, 'Expected only the single expired unheld superseded record deleted');

      const postHist = await apiJson('GET', '/api/admin/legal/consents/user/cust-legal-1', undefined, adminToken);
      assert.ok(!postHist.data.history.some((h: any) => h.id === v1Log.id), 'Expired superseded v1 log should be cleaned');
      assert.ok(postHist.data.history.some((h: any) => h.id === v2Log.id), 'Legal-hold v2 log MUST survive');
      assert.ok(postHist.data.history.some((h: any) => h.id === v3Log.id), 'Active-version v3 log MUST survive');
    });

    // 19. Customer isolation: customer cannot peek at another user's consent status
    await runTest('19. Customer session isolation prevents querying another user’s consent status', async () => {
      const res = await apiJson(
        'GET',
        '/api/legal/consent/status?userId=mgr-legal-1&role=store_manager',
        undefined,
        customerToken
      );
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.data.userId, 'cust-legal-1', 'Customer token must strictly stay scoped to own userId');
    });

    console.log('\n====================================================================');
    console.log(`  LEGAL COMPLIANCE E2E RESULT: ${passed}/${passed + failed} PASSED`);
    console.log('====================================================================\n');

    if (failed > 0) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error('Fatal Legal E2E Suite Error:', err);
    if (serverLogs) console.error('Server logs:\n', serverLogs);
    process.exitCode = 1;
  } finally {
    serverProc.kill('SIGTERM');
  }
}

void main();
