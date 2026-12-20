/**
 * Server-Side Legal Document CMS, Immutable Version Control, Consent Tracking,
 * XLSX Export Audit, and DPDP-Aware Retention Engine.
 *
 * - Syncs to Supabase PostgreSQL via getServerSupabaseAdmin() when configured.
 * - Maintains synchronized server state for instant operation in local/preview/test environments.
 * - All timestamps and SHA-256 content hashes are generated strictly on the server.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { resolveWritableDataFile } from './runtimePaths.ts';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';
import {
  extractPlainTextFromLegalHtml,
  sanitizeLegalHtml,
} from '../utils/legalHtmlSanitizer.ts';
import { PRIMARY_BRANCH } from '../config/branches.ts';
import type {
  ConsentTrackerRow,
  ConsentTrackerStats,
  LegalDocument,
  LegalDocumentAuditLog,
  LegalDocumentStatus,
  LegalDocumentType,
  LegalDocumentVersion,
  LegalExportLog,
  LegalRetentionRunLog,
  LegalRetentionSettings,
  PublishedLegalDocumentView,
  TermsAcceptanceLog,
} from '../types/legal.ts';

const STATE_FILE = resolveWritableDataFile('legal_cms_state.json');

const VALID_DOC_TYPES = new Set<LegalDocumentType>([
  'terms',
  'privacy',
  'refund',
  'cancellation',
  'shipping',
  'cookie',
  'other',
]);

export interface LegalActor {
  id: string;
  name: string;
  role: string;
  ipAddress?: string;
}

export interface RegisteredUserSummary {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface PersistedLegalState {
  documents: LegalDocument[];
  versions: LegalDocumentVersion[];
  acceptances: TermsAcceptanceLog[];
  auditLogs: LegalDocumentAuditLog[];
  exportLogs: LegalExportLog[];
  retentionSettings: LegalRetentionSettings;
  retentionRuns: LegalRetentionRunLog[];
}

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function slugify(value: string): string {
  return (
    String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || `legal-${Date.now()}`
  );
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function computeContentHash(params: {
  documentType: LegalDocumentType;
  title: string;
  versionNumber: number;
  effectiveDate: string;
  contentHtml: string;
}): string {
  const payload = JSON.stringify({
    documentType: params.documentType,
    title: params.title.trim(),
    versionNumber: params.versionNumber,
    effectiveDate: params.effectiveDate,
    contentHtml: params.contentHtml,
  });
  return sha256Hex(payload);
}

function buildSeedState(): PersistedLegalState {
  const now = '2026-12-01T00:00:00.000Z';
  const effectiveDate = '2026-12-01';

  const termsHtml = sanitizeLegalHtml(`
    <h2>Terms &amp; Conditions of Sale &amp; Platform Use — Javed Electronics</h2>
    <p>These Terms &amp; Conditions govern your access to and purchases from <strong>Javed Electronics</strong> (${PRIMARY_BRANCH.addressLine}, ${PRIMARY_BRANCH.city}, ${PRIMARY_BRANCH.state} - ${PRIMARY_BRANCH.pincode}; GSTIN on record: <strong>${PRIMARY_BRANCH.gstin}</strong> — see verified Business Identity in Footer). These terms are aligned with the <strong>Indian Contract Act, 1872</strong>, <strong>Consumer Protection Act, 2019</strong>, and <strong>Consumer Protection (E-Commerce) Rules, 2020</strong>.</p>
    <h3>1. Customer Eligibility</h3>
    <p>You must be at least 18 years of age and legally competent to contract under the Indian Contract Act, 1872. Minors may transact only through a parent or legal guardian.</p>
    <h3>2. Account Registration &amp; User Responsibilities</h3>
    <ul>
      <li>You agree to provide accurate identity, delivery address, PIN code, and contact details and keep your credentials confidential.</li>
      <li>You must not engage in fraudulent orders, fake reviews, chargeback abuse, automated scraping, or misuse of promotional codes.</li>
    </ul>
    <h3>3. Product Information, Pricing &amp; Transparency</h3>
    <ul>
      <li>All listed product prices are displayed inclusive of applicable Indian GST alongside MRP, discounts, delivery charges, and final payable amount prior to order confirmation—with no hidden fees.</li>
      <li>Pre-packaged electronics disclosures (MRP, Country of Origin, Manufacturer/Importer, Net Quantity) are provided per SKU in accordance with Legal Metrology (Packaged Commodities) Rules.</li>
    </ul>
    <h3>4. Order Placement, Acceptance &amp; Payment Terms</h3>
    <ul>
      <li>Placing an order constitutes an offer to purchase; acceptance occurs upon inventory confirmation and order dispatch/verification.</li>
      <li><strong>Direct UPI App Payments:</strong> Exact payable amounts and unique order references are locked server-side. Order confirmation follows Finance verification of bank credit (UTR).</li>
      <li><strong>Cash on Delivery (COD):</strong> Subject to serviceability verification and statutory cash limits under Section 269ST of the Income Tax Act, 1961 (no cash receipt of ₹2,00,000 or more).</li>
      <li><strong>Store Counter Pickup &amp; JE Cash:</strong> Settled transparently against GST invoices.</li>
    </ul>
    <h3>5. Delivery Conditions &amp; Open-Box Inspection</h3>
    <p>Estimated delivery timelines depend on PIN code serviceability, inventory availability, and operational cutoffs. Where Open-Box Delivery applies, customers inspect physical condition and accessories before sharing the Delivery OTP; this never waives statutory consumer remedies for Dead-on-Arrival (DOA), latent manufacturing defects, or wrong/spurious items.</p>
    <h3>6. Cancellation Conditions</h3>
    <p>Pre-dispatch cancellation is free of charge. Post-dispatch cancellations and refusals at doorstep are governed by our Refund &amp; Cancellation Policy.</p>
    <h3>7. Intellectual Property</h3>
    <p>Platform software, layout, Javed Electronics branding, and original content are protected under the Copyright Act, 1957 and Trade Marks Act, 1999. Third-party brand names and trademarks belong to their respective owners.</p>
    <h3>8. Account Suspension &amp; Limitation of Liability</h3>
    <p>Accounts involved in verified fraud, policy abuse, or unlawful activity may be suspended with notice where lawful. To the maximum extent permitted by Indian law, Javed Electronics is not liable for indirect or consequential damages beyond the order value, without limiting mandatory statutory rights under the Consumer Protection Act, 2019.</p>
    <h3>9. Dispute Resolution &amp; Governing Indian Law</h3>
    <p>These Terms are governed by the laws of India. Unresolved complaints may be escalated to our Grievance Officer (48-hour acknowledgment, 30-day resolution), the National Consumer Helpline (1915), or competent courts/consumer commissions in Maharashtra, India.</p>
  `);

  const privacyHtml = sanitizeLegalHtml(`
    <h2>Privacy and Policy — Javed Electronics</h2>
    <p><strong>Javed Electronics</strong> respects your privacy and operates as a Data Fiduciary aligned with India's <strong>Digital Personal Data Protection (DPDP) Act, 2023</strong>, the <strong>DPDP Rules, 2025</strong> (staggered commencement through May 13, 2027), and the currently applicable <strong>Information Technology Act, 2000 (Section 43A) &amp; IT (SPDI) Rules, 2011</strong>.</p>
    <h3>1. Personal Data Collected &amp; Specific Purpose</h3>
    <table>
      <thead>
        <tr><th>Data Category</th><th>Fields Collected</th><th>Specific Purpose</th></tr>
      </thead>
      <tbody>
        <tr><td>Identity &amp; Contact</td><td>Full Name, Mobile Number, Email</td><td>Account authentication, GST invoicing, transactional order &amp; delivery updates</td></tr>
        <tr><td>Delivery &amp; Location</td><td>Street Address, PIN Code, City/State, optional Map Pin</td><td>Hyperlocal &amp; courier dispatch, doorstep repair visits, delivery zone verification</td></tr>
        <tr><td>Order &amp; Payment References</td><td>Order history, GSTIN (optional B2B), UPI UTR/reference IDs</td><td>Order fulfillment, refund reconciliation, statutory tax accounting (no card CVV/UPI PIN stored)</td></tr>
        <tr><td>Consent &amp; Audit Proof</td><td>Policy Version, SHA-256 Hash, Server UTC Timestamp, IP Address</td><td>Verifiable legal consent evidence under DPDP Act Section 6</td></tr>
        <tr><td>Device &amp; Session Security</td><td>Random App/Browser Installation UUID, OS/Browser Category, Login/Logout Timestamps</td><td>Account security, multi-device session revocation (no covert canvas/WebGL fingerprinting)</td></tr>
        <tr><td>Partner / Rider / Staff KYC</td><td>Masked Aadhaar (last 4 digits), PAN, Bank IFSC/Account (onboarding only)</td><td>Statutory TDS/payout settlement and delivery partner verification</td></tr>
      </tbody>
    </table>
    <h3>2. Data Processing, Storage &amp; Security Safeguards</h3>
    <p>Personal data is stored in PostgreSQL with Row Level Security (RLS), role-based access controls, encrypted secrets at rest, and audit logging. We never sell your personal data.</p>
    <h3>3. Payment-Related Data Handling</h3>
    <p>For Direct UPI App payments, Javed Electronics generates only the server-locked payable amount and order reference. You authenticate directly inside your UPI app (GPay, PhonePe, Paytm, BHIM). We never collect or store UPI PINs, debit/credit card numbers, or CVV codes.</p>
    <h3>4. Third-Party Data Sharing</h3>
    <p>Data is shared strictly on a need-to-know basis with: (a) fulfilling store/hub branches and assigned riders, (b) Shiprocket for courier AWB/tracking, (c) Meta WhatsApp Business Cloud API for transactional alerts and opt-in campaigns, (d) Mappls/OpenStreetMap for map rendering (subject to cookie preferences), (e) Google Gemini AI server-side for support drafting (avoid entering sensitive KYC in chat), and (f) statutory GST/tax or law enforcement authorities when required by Indian law.</p>
    <h3>5. Cookies &amp; Tracking Technologies</h3>
    <p>Essential cookies maintain login sessions and cart state. Non-essential functional, analytics, and marketing technologies are controlled via our Cookie Consent Manager and remain disabled unless you opt in.</p>
    <h3>6. Data Retention Policy</h3>
    <ul>
      <li><strong>GST Invoices &amp; Financial Records:</strong> Retained for <strong>72 months (6 years)</strong> as mandated by Section 36 of the CGST Act, 2017.</li>
      <li><strong>Security &amp; Audit Logs:</strong> Retained for at least <strong>180 days</strong> aligned with CERT-In directions.</li>
      <li><strong>Account &amp; Marketing Data:</strong> Retained while your account is active or until you withdraw consent / request erasure.</li>
    </ul>
    <h3>7. Your Rights as a Data Principal &amp; Data Deletion Procedure</h3>
    <ul>
      <li><strong>Access &amp; Export:</strong> Download your profile, orders, and consent history anytime under <em>My Account &rarr; Privacy &amp; Data</em>.</li>
      <li><strong>Correction &amp; Consent Withdrawal:</strong> Update profile details or withdraw optional marketing/cookie consents anytime with equal ease.</li>
      <li><strong>Erasure / Account Deletion:</strong> Submit a formal erasure request under <em>My Account &rarr; Privacy &amp; Data</em>. Non-statutory profile and marketing data is anonymized/deleted within 15 days while preserving legally mandated GST invoices.</li>
    </ul>
    <h3>8. Privacy Complaints &amp; Grievance Redressal</h3>
    <p>For privacy inquiries or grievances, submit a formal ticket via our <strong>Grievance Officer &amp; Consumer Redressal</strong> portal or email the verified Privacy/Grievance contact displayed in the footer. All complaints are acknowledged within <strong>48 hours</strong> and resolved within <strong>30 days</strong>.</p>
  `);

  const refundHtml = sanitizeLegalHtml(`
    <h2>Refund, Return &amp; Cancellation Policy — Javed Electronics</h2>
    <p>Aligned with Rule 4(9) and Rule 6(3)(a) of the <strong>Consumer Protection (E-Commerce) Rules, 2020</strong> and our actual store, warehouse, and Finance verification workflows.</p>
    <h3>1. Pre-Dispatch Cancellation (Free)</h3>
    <p>Orders may be cancelled free of charge at any time before status changes to <em>Packed / Dispatched</em>. Prepaid amounts are refunded in full to the original payment source.</p>
    <h3>2. Post-Dispatch Cancellation</h3>
    <p>Once dispatched with a local rider or courier partner, cancellation requests are handled as doorstep return-to-origin (RTO). Verified delivery/shipping costs (if explicitly disclosed at checkout) may apply only for non-defective change-of-mind cancellations; no penalty applies if delivery is delayed beyond committed timelines or the package arrives damaged.</p>
    <h3>3. Failed &amp; Duplicate Payments</h3>
    <ul>
      <li><strong>Failed UPI/Online Payments:</strong> If money is debited from your bank account without order confirmation, your bank/PSP typically auto-reverses it within 3–5 business days. Share your UTR with Support/Grievance Desk for immediate Finance reconciliation.</li>
      <li><strong>Duplicate Payments:</strong> Verified duplicate UPI/online credits against the same order reference are refunded 100% to the originating bank/UPI source within 5–7 business days.</li>
    </ul>
    <h3>4. Damaged, Defective, Wrong or Missing Products</h3>
    <p>We <strong>never refuse</strong> returns or refunds for Dead-on-Arrival (DOA), manufacturing-defective, transit-damaged, wrong, spurious, or missing-item deliveries. Report issues within the 7-day return window (or immediately during Open-Box inspection) with invoice and photos/unboxing evidence.</p>
    <h3>5. Return Pickup &amp; Quality Check Procedure</h3>
    <p>Approved returns are picked up from your doorstep by our local rider or courier partner (or accepted at our store counter). Return items must include original box, accessories, manuals, and GST invoice. Upon warehouse/technician QC verification, replacement or refund is processed.</p>
    <h3>6. Refund Processing Timelines</h3>
    <ul>
      <li><strong>Prepaid UPI / Bank Transfer:</strong> 5–7 business days to original source / verified customer bank account after QC approval.</li>
      <li><strong>Cash on Delivery (COD):</strong> 5–7 business days via bank transfer/UPI (or optional instant JE Cash store credit only if explicitly chosen by customer).</li>
      <li>A statutory GST Credit Note (CGST Sec. 34) is generated for every refunded invoice.</li>
    </ul>
    <h3>7. Non-Returnable Categories (Change-of-Mind Only)</h3>
    <p>Where legally permissible, change-of-mind returns do not apply to opened hygiene/personal-care audio consumables (e.g., opened in-ear tips), digital software/recharge codes, physical-damage/liquid-damage items caused post-delivery, or customized orders—<strong>except</strong> when delivered defective, damaged, wrong, or missing parts.</p>
  `);

  const shippingHtml = sanitizeLegalHtml(`
    <h2>Shipping &amp; Delivery Policy — Javed Electronics</h2>
    <h3>1. Delivery Coverage</h3>
    <p>We provide local hyperlocal delivery across serviceable PIN codes in Nalasopara, Vasai, Virar &amp; Palghar (Mumbai MMR) from our nearest active branch, plus Shiprocket courier delivery to additional serviceable Indian PIN codes. Customers may also choose free Store Counter Pickup.</p>
    <h3>2. Estimated Delivery Times</h3>
    <ul>
      <li><strong>Hyperlocal Delivery:</strong> Confirmed orders placed before the daily cutoff (5:00 PM) are typically dispatched same-day; estimated delivery window is shown transparently at checkout based on branch inventory and distance.</li>
      <li><strong>Courier Delivery:</strong> Estimated 2–6 business days depending on destination PIN code and courier transit schedules.</li>
    </ul>
    <h3>3. Delivery Charges</h3>
    <p>All applicable delivery, handling, or COD fees—as well as free-delivery order thresholds—are itemized clearly in the cart and checkout summary prior to order confirmation.</p>
    <h3>4. Order Tracking</h3>
    <p>Track real-time status (Confirmed, Packed, Out for Delivery with OTP/Rider details, or Shiprocket AWB tracking) anytime in <em>My Orders</em> or via the Order Tracking modal.</p>
    <h3>5. Failed Delivery Attempts &amp; Customer Unavailability</h3>
    <p>If you are unavailable at the delivery address, our rider/courier will attempt contact via phone and schedule up to <strong>2 re-attempts</strong>. After repeated failed attempts due to customer unavailability or unreachable phone, the order returns to the fulfilling branch; prepaid orders are refunded after return receipt.</p>
    <h3>6. Damaged Packages &amp; Undelivered Orders</h3>
    <p>Do not accept tampered or visibly crushed outer packages—record a photo/note at doorstep and reject delivery or flag during Open-Box inspection. For undelivered orders marked delivered in error or stuck in transit, raise a ticket immediately via Support or the Grievance Portal for priority investigation and replacement/full refund.</p>
  `);

  const cookieHtml = sanitizeLegalHtml(`
    <h2>Cookie &amp; Local Storage Policy — Javed Electronics</h2>
    <p>This Cookie Policy explains how <strong>Javed Electronics</strong> uses cookies, browser local storage, and similar technologies, and how you can manage or withdraw your consent at any time.</p>
    <h3>1. Cookie &amp; Storage Categories</h3>
    <table>
      <thead>
        <tr><th>Category</th><th>Required?</th><th>Purpose &amp; Examples</th></tr>
      </thead>
      <tbody>
        <tr><td><strong>Essential</strong></td><td>Always Active</td><td>Authentication sessions, shopping cart items, checkout security, CSRF/session integrity, and saving your cookie consent choice.</td></tr>
        <tr><td><strong>Functional</strong></td><td>Optional (Opt-in)</td><td>Interactive map tiles (Mappls / OpenStreetMap / CartoDB), AI support assistant context, and saved UI preferences.</td></tr>
        <tr><td><strong>Analytics</strong></td><td>Optional (Opt-in)</td><td>Aggregated storefront performance and navigation diagnostics (disabled by default until you consent).</td></tr>
        <tr><td><strong>Marketing</strong></td><td>Optional (Opt-in)</td><td>Promotional campaign personalization and opt-in WhatsApp/offer notifications (disabled by default until you consent).</td></tr>
      </tbody>
    </table>
    <h3>2. Managing &amp; Withdrawing Consent</h3>
    <p>You can choose <strong>Accept All</strong>, <strong>Reject Non-Essential</strong>, or <strong>Customize</strong> via our Cookie Consent Banner, and modify or withdraw your non-essential preferences at any time by clicking <strong>Cookie Preferences</strong> in the website footer. Your choice, timestamp, and policy version are recorded for audit transparency.</p>
    <h3>3. Notice Regarding Legal Consents</h3>
    <p>Cookie preferences govern browser storage and optional third-party scripts only and do not substitute for mandatory contractual acknowledgments or separate DPDP data-processing consents.</p>
  `);

  const docs: LegalDocument[] = [];
  const versions: LegalDocumentVersion[] = [];

  const seeds: Array<{
    id: string;
    slug: string;
    documentType: LegalDocumentType;
    title: string;
    isMandatory: boolean;
    html: string;
  }> = [
    {
      id: 'legdoc-terms',
      slug: 'terms-and-conditions',
      documentType: 'terms',
      title: 'Terms & Conditions',
      isMandatory: true,
      html: termsHtml,
    },
    {
      id: 'legdoc-privacy',
      slug: 'privacy-policy',
      documentType: 'privacy',
      title: 'Privacy and Policy',
      isMandatory: true,
      html: privacyHtml,
    },
    {
      id: 'legdoc-refund',
      slug: 'refund-and-cancellation-policy',
      documentType: 'refund',
      title: 'Refund & Cancellation Policy',
      isMandatory: false,
      html: refundHtml,
    },
    {
      id: 'legdoc-shipping',
      slug: 'shipping-and-delivery-policy',
      documentType: 'shipping',
      title: 'Shipping & Delivery Policy',
      isMandatory: false,
      html: shippingHtml,
    },
    {
      id: 'legdoc-cookie',
      slug: 'cookie-policy',
      documentType: 'cookie',
      title: 'Cookie Policy',
      isMandatory: false,
      html: cookieHtml,
    },
  ];

  for (const s of seeds) {
    const versionId = `${s.id}-v1`;
    const hash = computeContentHash({
      documentType: s.documentType,
      title: s.title,
      versionNumber: 1,
      effectiveDate,
      contentHtml: s.html,
    });
    docs.push({
      id: s.id,
      slug: s.slug,
      documentType: s.documentType,
      title: s.title,
      isMandatory: s.isMandatory,
      applicableRoles: ['customer', 'store_manager', 'seller', 'delivery_staff', 'finance_staff', 'dispatch_staff'],
      activeVersionId: versionId,
      currentVersionNumber: 1,
      status: 'published',
      createdBy: 'system',
      createdAt: now,
      updatedAt: now,
    });
    versions.push({
      id: versionId,
      documentId: s.id,
      versionNumber: 1,
      title: s.title,
      documentType: s.documentType,
      contentHtml: s.html,
      contentText: extractPlainTextFromLegalHtml(s.html),
      contentHash: hash,
      effectiveDate,
      status: 'published',
      restoredFromVersionId: null,
      createdBy: 'system',
      createdAt: now,
      publishedAt: now,
      publishedBy: 'system',
    });
  }

  return {
    documents: docs,
    versions,
    acceptances: [],
    auditLogs: [],
    exportLogs: [],
    retentionSettings: {
      retentionDays: 30,
      autoCleanupEnabled: false,
      preserveActiveVersionConsents: true,
      preserveLegalHold: true,
      dpdpReviewAcknowledged: false,
      dpdpReviewNotes:
        'Default 30-day automatic cleanup is paused until legal review verifies Indian DPDP Act 2023 (Section 6 consent proof) & CGST / Consumer Protection retention rules.',
      lastCleanupAt: null,
      lastDeletedCount: 0,
      updatedBy: 'system',
      updatedAt: now,
    },
    retentionRuns: [],
  };
}

class LegalComplianceEngine {
  private state: PersistedLegalState;
  private persistenceDisabled: boolean;

  constructor() {
    this.persistenceDisabled = process.env.LEGAL_TEST_ISOLATED === '1' || process.env.RBAC_TEST_MODE === '1';
    this.state = this.loadState();
  }

  private loadState(): PersistedLegalState {
    if (!this.persistenceDisabled) {
      try {
        if (fs.existsSync(STATE_FILE)) {
          const raw = fs.readFileSync(STATE_FILE, 'utf8');
          const parsed = JSON.parse(raw) as Partial<PersistedLegalState>;
          if (Array.isArray(parsed.documents) && parsed.documents.length > 0 && Array.isArray(parsed.versions)) {
            const seed = buildSeedState();
            const docs = [...parsed.documents];
            const vers = [...parsed.versions];
            // Non-destructively add Cookie Policy if missing from pre-existing state
            if (!docs.some((d) => d.documentType === 'cookie')) {
              const cookieDoc = seed.documents.find((d) => d.documentType === 'cookie');
              const cookieVer = seed.versions.find((v) => v.documentType === 'cookie');
              if (cookieDoc && cookieVer) {
                docs.push(cookieDoc);
                vers.push(cookieVer);
              }
            }
            // Update default seeded Privacy Policy title to Privacy and Policy
            for (const doc of docs) {
              if (
                doc.id === 'legdoc-privacy' &&
                (doc.title === 'Privacy Policy' || doc.title === 'Privacy Policy (DPDP)')
              ) {
                doc.title = 'Privacy and Policy';
              }
            }
            for (const ver of vers) {
              if (
                ver.documentId === 'legdoc-privacy' &&
                (ver.title === 'Privacy Policy' || ver.title === 'Privacy Policy (DPDP)')
              ) {
                ver.title = 'Privacy and Policy';
                ver.contentHtml = ver.contentHtml.replace(
                  '<h2>Privacy Policy &amp; DPDP Act, 2023 Data Notice — Javed Electronics</h2>',
                  '<h2>Privacy and Policy — Javed Electronics</h2>'
                );
              }
            }
            return {
              documents: docs,
              versions: vers,
              acceptances: Array.isArray(parsed.acceptances) ? parsed.acceptances : [],
              auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
              exportLogs: Array.isArray(parsed.exportLogs) ? parsed.exportLogs : [],
              retentionSettings: parsed.retentionSettings || seed.retentionSettings,
              retentionRuns: Array.isArray(parsed.retentionRuns) ? parsed.retentionRuns : [],
            };
          }
        }
      } catch {
        // Fallback to clean seed
      }
    }
    return buildSeedState();
  }

  private persistState(): void {
    if (this.persistenceDisabled) return;
    try {
      fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
      fs.writeFileSync(STATE_FILE, JSON.stringify(this.state, null, 2), 'utf8');
    } catch {
      // Ignore non-writable container edge cases
    }
  }

  private appendAudit(actor: LegalActor, action: string, documentId: string | null, versionId: string | null, details: Record<string, unknown>): void {
    const entry: LegalDocumentAuditLog = {
      id: makeId('LEGAUD'),
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action,
      documentId,
      versionId,
      details,
      ipAddress: actor.ipAddress || null,
      createdAt: new Date().toISOString(),
    };
    this.state.auditLogs.unshift(entry);
    if (this.state.auditLogs.length > 5000) {
      this.state.auditLogs.length = 5000;
    }

    // Best-effort async write-through to Supabase PostgreSQL when live
    const client = getServerSupabaseAdmin();
    if (client) {
      void client.from('legal_document_audit_logs').insert({
        id: entry.id,
        actor_id: entry.actorId,
        actor_name: entry.actorName,
        actor_role: entry.actorRole,
        action: entry.action,
        document_id: entry.documentId,
        version_id: entry.versionId,
        details_json: entry.details,
        ip_address: entry.ipAddress,
        created_at: entry.createdAt,
      });
    }
  }

  private async syncDocumentToPostgres(doc: LegalDocument): Promise<void> {
    const client = getServerSupabaseAdmin();
    if (!client) return;
    try {
      await client.from('legal_documents').upsert(
        {
          id: doc.id,
          slug: doc.slug,
          document_type: doc.documentType,
          title: doc.title,
          is_mandatory: doc.isMandatory,
          applicable_roles: doc.applicableRoles,
          active_version_id: doc.activeVersionId || null,
          current_version_number: doc.currentVersionNumber,
          status: doc.status,
          created_by: doc.createdBy,
          created_at: doc.createdAt,
          updated_at: doc.updatedAt,
        },
        { onConflict: 'id' }
      );
    } catch {
      // Keep non-blocking if migration hasn't been applied yet
    }
  }

  private async syncVersionToPostgres(ver: LegalDocumentVersion): Promise<void> {
    const client = getServerSupabaseAdmin();
    if (!client) return;
    try {
      await client.from('legal_document_versions').upsert(
        {
          id: ver.id,
          document_id: ver.documentId,
          version_number: ver.versionNumber,
          title: ver.title,
          document_type: ver.documentType,
          content_html: ver.contentHtml,
          content_text: ver.contentText,
          content_hash: ver.contentHash,
          effective_date: ver.effectiveDate,
          status: ver.status,
          restored_from_version_id: ver.restoredFromVersionId || null,
          created_by: ver.createdBy,
          created_at: ver.createdAt,
          published_at: ver.publishedAt || null,
          published_by: ver.publishedBy || null,
          archived_at: ver.archivedAt || null,
          archived_by: ver.archivedBy || null,
        },
        { onConflict: 'id' }
      );
    } catch {
      // Non-blocking fallback
    }
  }

  private async syncAcceptanceToPostgres(log: TermsAcceptanceLog): Promise<void> {
    const client = getServerSupabaseAdmin();
    if (!client) return;
    try {
      await client.from('terms_acceptance_logs').insert({
        id: log.id,
        user_id: log.userId,
        user_name: log.userName,
        user_identifier: log.userIdentifier,
        user_role: log.userRole,
        document_id: log.documentId,
        document_version_id: log.documentVersionId,
        document_type: log.documentType,
        accepted_version: log.acceptedVersion,
        document_content_hash: log.documentContentHash,
        acceptance_status: log.acceptanceStatus === 'pending' ? 'accepted' : log.acceptanceStatus,
        accepted_at: log.acceptedAt,
        ip_address: log.ipAddress || null,
        user_agent: log.userAgent || null,
        legal_hold: log.legalHold,
        legal_hold_reason: log.legalHoldReason || null,
        retention_eligible_at: log.retentionEligibleAt || null,
      });
    } catch {
      // Non-blocking fallback
    }
  }

  private countAcceptancesForVersion(versionId: string): number {
    return this.state.acceptances.filter((a) => a.documentVersionId === versionId).length;
  }

  private enrichDocument(doc: LegalDocument): LegalDocument {
    const docVersions = this.state.versions
      .filter((v) => v.documentId === doc.id)
      .sort((a, b) => b.versionNumber - a.versionNumber)
      .map((v) => ({
        ...v,
        acceptanceCount: this.countAcceptancesForVersion(v.id),
      }));
    const activeVersion = doc.activeVersionId
      ? docVersions.find((v) => v.id === doc.activeVersionId) || null
      : null;
    return {
      ...doc,
      activeVersion,
      versions: docVersions,
    };
  }

  // =========================================================================
  // PUBLIC READERS (PUBLISHED ONLY — NEVER DRAFTS OR ARCHIVED)
  // =========================================================================

  public getPublishedDocuments(filters?: {
    documentType?: LegalDocumentType;
    mandatoryOnly?: boolean;
    role?: string;
  }): PublishedLegalDocumentView[] {
    const out: PublishedLegalDocumentView[] = [];
    for (const doc of this.state.documents) {
      if (doc.status !== 'published' || !doc.activeVersionId) continue;
      if (filters?.documentType && doc.documentType !== filters.documentType) continue;
      if (filters?.mandatoryOnly && !doc.isMandatory) continue;
      if (
        filters?.role &&
        Array.isArray(doc.applicableRoles) &&
        doc.applicableRoles.length > 0 &&
        !doc.applicableRoles.includes('*') &&
        !doc.applicableRoles.includes(filters.role)
      ) {
        continue;
      }

      const ver = this.state.versions.find(
        (v) => v.id === doc.activeVersionId && v.status === 'published'
      );
      if (!ver) continue;

      out.push({
        documentId: doc.id,
        slug: doc.slug,
        documentType: doc.documentType,
        title: ver.title,
        isMandatory: doc.isMandatory,
        applicableRoles: doc.applicableRoles,
        versionId: ver.id,
        versionNumber: ver.versionNumber,
        contentHtml: ver.contentHtml,
        contentText: ver.contentText,
        contentHash: ver.contentHash,
        effectiveDate: ver.effectiveDate,
        publishedAt: ver.publishedAt || ver.createdAt,
        publishedBy: ver.publishedBy || ver.createdBy,
      });
    }
    return out;
  }

  public getPublishedDocumentByType(documentType: LegalDocumentType): PublishedLegalDocumentView | null {
    const list = this.getPublishedDocuments({ documentType });
    return list[0] || null;
  }

  // =========================================================================
  // ADMIN CMS: CREATE, EDIT DRAFT, PUBLISH, UNPUBLISH, ARCHIVE, DELETE, RESTORE
  // =========================================================================

  public listAllDocumentsForAdmin(): LegalDocument[] {
    return this.state.documents
      .map((d) => this.enrichDocument(d))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  public getVersionById(versionId: string): LegalDocumentVersion | null {
    const v = this.state.versions.find((item) => item.id === versionId);
    if (!v) return null;
    return {
      ...v,
      acceptanceCount: this.countAcceptancesForVersion(v.id),
    };
  }

  public createDocumentWithDraft(
    input: {
      title: string;
      documentType: LegalDocumentType;
      contentHtml: string;
      effectiveDate: string;
      isMandatory?: boolean;
      applicableRoles?: string[];
    },
    actor: LegalActor
  ): { ok: true; document: LegalDocument; version: LegalDocumentVersion } | { ok: false; status: number; error: string } {
    const title = String(input.title || '').trim().slice(0, 160);
    if (title.length < 3) {
      return { ok: false, status: 400, error: 'Document title must be at least 3 characters.' };
    }
    if (!VALID_DOC_TYPES.has(input.documentType)) {
      return { ok: false, status: 400, error: 'Invalid legal document type.' };
    }
    const cleanHtml = sanitizeLegalHtml(input.contentHtml);
    const plainText = extractPlainTextFromLegalHtml(cleanHtml);
    if (plainText.length < 10) {
      return { ok: false, status: 400, error: 'Document content must contain at least 10 characters of readable text.' };
    }
    const effectiveDate = /^\d{4}-\d{2}-\d{2}$/.test(String(input.effectiveDate || ''))
      ? String(input.effectiveDate)
      : new Date().toISOString().slice(0, 10);

    const now = new Date().toISOString();
    const docId = makeId('LEGDOC');
    const verId = makeId('LEGVER');

    let baseSlug = slugify(title);
    if (this.state.documents.some((d) => d.slug === baseSlug)) {
      baseSlug = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;
    }

    const isMandatory =
      input.isMandatory !== undefined
        ? Boolean(input.isMandatory)
        : input.documentType === 'terms' || input.documentType === 'privacy';

    const applicableRoles =
      Array.isArray(input.applicableRoles) && input.applicableRoles.length > 0
        ? input.applicableRoles.map((r) => String(r).trim()).filter(Boolean)
        : ['customer'];

    const doc: LegalDocument = {
      id: docId,
      slug: baseSlug,
      documentType: input.documentType,
      title,
      isMandatory,
      applicableRoles,
      activeVersionId: null,
      currentVersionNumber: 1,
      status: 'draft',
      createdBy: actor.id,
      createdAt: now,
      updatedAt: now,
    };

    const contentHash = computeContentHash({
      documentType: input.documentType,
      title,
      versionNumber: 1,
      effectiveDate,
      contentHtml: cleanHtml,
    });

    const version: LegalDocumentVersion = {
      id: verId,
      documentId: docId,
      versionNumber: 1,
      title,
      documentType: input.documentType,
      contentHtml: cleanHtml,
      contentText: plainText,
      contentHash,
      effectiveDate,
      status: 'draft',
      restoredFromVersionId: null,
      createdBy: actor.id,
      createdAt: now,
      publishedAt: null,
      publishedBy: null,
    };

    this.state.documents.unshift(doc);
    this.state.versions.unshift(version);
    this.appendAudit(actor, 'legal.document.create_draft', doc.id, version.id, {
      title: doc.title,
      documentType: doc.documentType,
      versionNumber: 1,
      isMandatory: doc.isMandatory,
    });
    this.persistState();
    void this.syncDocumentToPostgres(doc);
    void this.syncVersionToPostgres(version);

    return { ok: true, document: this.enrichDocument(doc), version };
  }

  /**
   * Creates a brand-new draft version (v+1) from an existing document (e.g., editing a published doc).
   * NEVER overwrites a published version.
   */
  public createDraftFromDocument(
    documentId: string,
    input: {
      title?: string;
      contentHtml?: string;
      effectiveDate?: string;
      isMandatory?: boolean;
      applicableRoles?: string[];
    },
    actor: LegalActor
  ): { ok: true; document: LegalDocument; version: LegalDocumentVersion } | { ok: false; status: number; error: string } {
    const doc = this.state.documents.find((d) => d.id === documentId);
    if (!doc) {
      return { ok: false, status: 404, error: 'Legal document not found.' };
    }

    // Reuse existing open draft if caller explicitly edits an existing draft? No — return new version only when no draft exists or clone cleanly.
    const latestVersion = this.state.versions
      .filter((v) => v.documentId === doc.id)
      .sort((a, b) => b.versionNumber - a.versionNumber)[0];

    const nextVersionNumber = (latestVersion?.versionNumber || doc.currentVersionNumber || 0) + 1;
    const title = String(input.title || latestVersion?.title || doc.title).trim().slice(0, 160);
    const cleanHtml = sanitizeLegalHtml(input.contentHtml ?? latestVersion?.contentHtml ?? '');
    const plainText = extractPlainTextFromLegalHtml(cleanHtml);
    if (plainText.length < 10) {
      return { ok: false, status: 400, error: 'Draft content must contain at least 10 characters.' };
    }
    const effectiveDate = /^\d{4}-\d{2}-\d{2}$/.test(String(input.effectiveDate || ''))
      ? String(input.effectiveDate)
      : latestVersion?.effectiveDate || new Date().toISOString().slice(0, 10);

    const now = new Date().toISOString();
    const verId = makeId('LEGVER');
    const contentHash = computeContentHash({
      documentType: doc.documentType,
      title,
      versionNumber: nextVersionNumber,
      effectiveDate,
      contentHtml: cleanHtml,
    });

    const newDraft: LegalDocumentVersion = {
      id: verId,
      documentId: doc.id,
      versionNumber: nextVersionNumber,
      title,
      documentType: doc.documentType,
      contentHtml: cleanHtml,
      contentText: plainText,
      contentHash,
      effectiveDate,
      status: 'draft',
      restoredFromVersionId: null,
      createdBy: actor.id,
      createdAt: now,
      publishedAt: null,
      publishedBy: null,
    };

    if (input.isMandatory !== undefined) doc.isMandatory = Boolean(input.isMandatory);
    if (Array.isArray(input.applicableRoles) && input.applicableRoles.length > 0) {
      doc.applicableRoles = input.applicableRoles.map((r) => String(r).trim()).filter(Boolean);
    }
    doc.currentVersionNumber = nextVersionNumber;
    doc.updatedAt = now;

    this.state.versions.unshift(newDraft);
    this.appendAudit(actor, 'legal.version.create_draft', doc.id, newDraft.id, {
      versionNumber: nextVersionNumber,
      basedOnVersion: latestVersion?.versionNumber || null,
    });
    this.persistState();
    void this.syncDocumentToPostgres(doc);
    void this.syncVersionToPostgres(newDraft);

    return { ok: true, document: this.enrichDocument(doc), version: newDraft };
  }

  /**
   * Edits an existing DRAFT version. If caller tries to edit a published/archived version,
   * automatically blocks overwrite (409) to guarantee published version immutability.
   */
  public updateDraftVersion(
    versionId: string,
    input: {
      title?: string;
      contentHtml?: string;
      effectiveDate?: string;
      isMandatory?: boolean;
      applicableRoles?: string[];
    },
    actor: LegalActor
  ): { ok: true; document: LegalDocument; version: LegalDocumentVersion } | { ok: false; status: number; error: string } {
    const version = this.state.versions.find((v) => v.id === versionId);
    if (!version) {
      return { ok: false, status: 404, error: 'Legal document version not found.' };
    }
    if (version.status !== 'draft' || version.publishedAt) {
      return {
        ok: false,
        status: 409,
        error: 'Published or archived legal versions are immutable and cannot be overwritten. Create a new draft version instead.',
      };
    }

    const doc = this.state.documents.find((d) => d.id === version.documentId);
    if (!doc) {
      return { ok: false, status: 404, error: 'Parent legal document not found.' };
    }

    const title = input.title !== undefined ? String(input.title).trim().slice(0, 160) : version.title;
    if (title.length < 3) {
      return { ok: false, status: 400, error: 'Document title must be at least 3 characters.' };
    }
    const cleanHtml = input.contentHtml !== undefined ? sanitizeLegalHtml(input.contentHtml) : version.contentHtml;
    const plainText = extractPlainTextFromLegalHtml(cleanHtml);
    if (plainText.length < 10) {
      return { ok: false, status: 400, error: 'Document content must contain at least 10 characters.' };
    }
    const effectiveDate =
      input.effectiveDate && /^\d{4}-\d{2}-\d{2}$/.test(input.effectiveDate)
        ? input.effectiveDate
        : version.effectiveDate;

    version.title = title;
    version.contentHtml = cleanHtml;
    version.contentText = plainText;
    version.effectiveDate = effectiveDate;
    version.contentHash = computeContentHash({
      documentType: version.documentType,
      title,
      versionNumber: version.versionNumber,
      effectiveDate,
      contentHtml: cleanHtml,
    });

    if (input.isMandatory !== undefined) doc.isMandatory = Boolean(input.isMandatory);
    if (Array.isArray(input.applicableRoles) && input.applicableRoles.length > 0) {
      doc.applicableRoles = input.applicableRoles.map((r) => String(r).trim()).filter(Boolean);
    }
    if (!doc.activeVersionId) {
      doc.title = title;
    }
    doc.updatedAt = new Date().toISOString();

    this.appendAudit(actor, 'legal.version.update_draft', doc.id, version.id, {
      versionNumber: version.versionNumber,
      contentHash: version.contentHash,
    });
    this.persistState();
    void this.syncDocumentToPostgres(doc);
    void this.syncVersionToPostgres(version);

    return { ok: true, document: this.enrichDocument(doc), version };
  }

  public publishVersion(
    versionId: string,
    actor: LegalActor
  ): { ok: true; document: LegalDocument; version: LegalDocumentVersion } | { ok: false; status: number; error: string } {
    const version = this.state.versions.find((v) => v.id === versionId);
    if (!version) {
      return { ok: false, status: 404, error: 'Legal document version not found.' };
    }
    if (version.status === 'published') {
      return { ok: false, status: 409, error: 'This version is already published.' };
    }
    if (version.status === 'archived') {
      return {
        ok: false,
        status: 409,
        error: 'Archived versions cannot be re-published directly. Use Restore to publish as a new version.',
      };
    }

    const doc = this.state.documents.find((d) => d.id === version.documentId);
    if (!doc) {
      return { ok: false, status: 404, error: 'Parent legal document not found.' };
    }

    const now = new Date().toISOString();

    // Archive any prior published version of the SAME document (preserving all history & acceptances!)
    for (const other of this.state.versions) {
      if (other.documentId === doc.id && other.id !== version.id && other.status === 'published') {
        other.status = 'archived';
        other.archivedAt = now;
        other.archivedBy = actor.id;
        void this.syncVersionToPostgres(other);
      }
    }

    // Recompute authoritative server SHA-256 hash on publish
    version.contentHtml = sanitizeLegalHtml(version.contentHtml);
    version.contentText = extractPlainTextFromLegalHtml(version.contentHtml);
    version.contentHash = computeContentHash({
      documentType: version.documentType,
      title: version.title,
      versionNumber: version.versionNumber,
      effectiveDate: version.effectiveDate,
      contentHtml: version.contentHtml,
    });
    version.status = 'published';
    version.publishedAt = now;
    version.publishedBy = actor.id;

    doc.title = version.title;
    doc.activeVersionId = version.id;
    doc.status = 'published';
    doc.currentVersionNumber = Math.max(doc.currentVersionNumber, version.versionNumber);
    doc.updatedAt = now;

    // Mark prior acceptances on this document as 'superseded' while keeping full evidence intact
    for (const acc of this.state.acceptances) {
      if (acc.documentId === doc.id && acc.documentVersionId !== version.id && acc.acceptanceStatus === 'accepted') {
        acc.acceptanceStatus = 'superseded';
      }
    }

    this.appendAudit(actor, 'legal.version.publish', doc.id, version.id, {
      documentType: doc.documentType,
      versionNumber: version.versionNumber,
      contentHash: version.contentHash,
      effectiveDate: version.effectiveDate,
      isMandatory: doc.isMandatory,
    });
    this.persistState();
    void this.syncDocumentToPostgres(doc);
    void this.syncVersionToPostgres(version);

    return { ok: true, document: this.enrichDocument(doc), version };
  }

  public unpublishVersion(
    versionId: string,
    actor: LegalActor
  ): { ok: true; document: LegalDocument; version: LegalDocumentVersion } | { ok: false; status: number; error: string } {
    const version = this.state.versions.find((v) => v.id === versionId);
    if (!version) {
      return { ok: false, status: 404, error: 'Legal document version not found.' };
    }
    if (version.status !== 'published') {
      return { ok: false, status: 409, error: 'Only currently published versions can be unpublished.' };
    }
    const doc = this.state.documents.find((d) => d.id === version.documentId);
    if (!doc) {
      return { ok: false, status: 404, error: 'Parent legal document not found.' };
    }

    const now = new Date().toISOString();
    version.status = 'unpublished';
    if (doc.activeVersionId === version.id) {
      doc.activeVersionId = null;
      doc.status = 'unpublished';
    }
    doc.updatedAt = now;

    this.appendAudit(actor, 'legal.version.unpublish', doc.id, version.id, {
      versionNumber: version.versionNumber,
    });
    this.persistState();
    void this.syncDocumentToPostgres(doc);
    void this.syncVersionToPostgres(version);

    return { ok: true, document: this.enrichDocument(doc), version };
  }

  public archiveVersion(
    versionId: string,
    actor: LegalActor
  ): { ok: true; document: LegalDocument; version: LegalDocumentVersion } | { ok: false; status: number; error: string } {
    const version = this.state.versions.find((v) => v.id === versionId);
    if (!version) {
      return { ok: false, status: 404, error: 'Legal document version not found.' };
    }
    if (version.status === 'archived') {
      return { ok: false, status: 409, error: 'Version is already archived.' };
    }
    const doc = this.state.documents.find((d) => d.id === version.documentId);
    if (!doc) {
      return { ok: false, status: 404, error: 'Parent legal document not found.' };
    }

    const now = new Date().toISOString();
    version.status = 'archived';
    version.archivedAt = now;
    version.archivedBy = actor.id;
    if (doc.activeVersionId === version.id) {
      doc.activeVersionId = null;
      doc.status = 'archived';
    }
    doc.updatedAt = now;

    this.appendAudit(actor, 'legal.version.archive', doc.id, version.id, {
      versionNumber: version.versionNumber,
    });
    this.persistState();
    void this.syncDocumentToPostgres(doc);
    void this.syncVersionToPostgres(version);

    return { ok: true, document: this.enrichDocument(doc), version };
  }

  /**
   * Restores an older version strictly by creating and publishing a brand-new immutable version (v+1).
   */
  public restoreVersionAsNewPublished(
    sourceVersionId: string,
    effectiveDateInput: string | undefined,
    actor: LegalActor
  ): { ok: true; document: LegalDocument; version: LegalDocumentVersion } | { ok: false; status: number; error: string } {
    const source = this.state.versions.find((v) => v.id === sourceVersionId);
    if (!source) {
      return { ok: false, status: 404, error: 'Source version not found.' };
    }
    const doc = this.state.documents.find((d) => d.id === source.documentId);
    if (!doc) {
      return { ok: false, status: 404, error: 'Parent legal document not found.' };
    }

    const draftRes = this.createDraftFromDocument(
      doc.id,
      {
        title: source.title,
        contentHtml: source.contentHtml,
        effectiveDate: effectiveDateInput || new Date().toISOString().slice(0, 10),
      },
      actor
    );
    if (!draftRes.ok) return draftRes;

    // Stamp restoredFromVersionId before publishing
    const targetDraft = this.state.versions.find((v) => v.id === draftRes.version.id);
    if (targetDraft) {
      targetDraft.restoredFromVersionId = source.id;
    }

    const pubRes = this.publishVersion(draftRes.version.id, actor);
    if (pubRes.ok) {
      this.appendAudit(actor, 'legal.version.restore_published', doc.id, pubRes.version.id, {
        restoredFromVersionId: source.id,
        restoredFromVersionNumber: source.versionNumber,
        newVersionNumber: pubRes.version.versionNumber,
      });
      this.persistState();
    }
    return pubRes;
  }

  /**
   * Deletes ONLY an unreferenced DRAFT version.
   * Never deletes published versions or any version referenced by terms_acceptance_logs.
   */
  public deleteDraftVersion(
    versionId: string,
    actor: LegalActor
  ): { ok: true; deletedVersionId: string; documentDeleted: boolean } | { ok: false; status: number; error: string } {
    const versionIdx = this.state.versions.findIndex((v) => v.id === versionId);
    if (versionIdx === -1) {
      return { ok: false, status: 404, error: 'Legal document version not found.' };
    }
    const version = this.state.versions[versionIdx];
    if (version.status !== 'draft' || version.publishedAt) {
      return {
        ok: false,
        status: 409,
        error: 'Published, unpublished, or archived versions cannot be deleted. Only unreferenced drafts may be deleted.',
      };
    }
    const refCount = this.countAcceptancesForVersion(version.id);
    if (refCount > 0) {
      return {
        ok: false,
        status: 409,
        error: `Cannot delete version referenced by ${refCount} user acceptance record(s).`,
      };
    }

    const docId = version.documentId;
    this.state.versions.splice(versionIdx, 1);

    // If parent document has no remaining versions and zero acceptances, remove parent document shell too
    let documentDeleted = false;
    const remainingForDoc = this.state.versions.filter((v) => v.documentId === docId);
    const docAcceptances = this.state.acceptances.filter((a) => a.documentId === docId).length;
    if (remainingForDoc.length === 0 && docAcceptances === 0) {
      this.state.documents = this.state.documents.filter((d) => d.id !== docId);
      documentDeleted = true;
    }

    this.appendAudit(actor, 'legal.version.delete_draft', docId, version.id, {
      versionNumber: version.versionNumber,
      documentDeleted,
    });
    this.persistState();

    const client = getServerSupabaseAdmin();
    if (client) {
      void client.from('legal_document_versions').delete().eq('id', version.id);
    }

    return { ok: true, deletedVersionId: version.id, documentDeleted };
  }

  // =========================================================================
  // USER CONSENT VERIFICATION & RECORDING (SERVER-TIMESTAMPED)
  // =========================================================================

  public getUserConsentStatus(params: {
    userId: string;
    role?: string;
  }): {
    compliant: boolean;
    requiredDocuments: PublishedLegalDocumentView[];
    missingDocuments: PublishedLegalDocumentView[];
    acceptedHistory: TermsAcceptanceLog[];
  } {
    const userId = String(params.userId || '').trim();
    const role = String(params.role || 'customer').trim();
    const requiredDocuments = this.getPublishedDocuments({ mandatoryOnly: true, role });
    const userLogs = this.state.acceptances
      .filter((a) => a.userId === userId)
      .sort((a, b) => new Date(b.acceptedAt || 0).getTime() - new Date(a.acceptedAt || 0).getTime());

    const acceptedVersionIds = new Set(userLogs.map((l) => l.documentVersionId));
    const missingDocuments = requiredDocuments.filter((doc) => !acceptedVersionIds.has(doc.versionId));

    return {
      compliant: missingDocuments.length === 0,
      requiredDocuments,
      missingDocuments,
      acceptedHistory: userLogs,
    };
  }

  public recordUserConsent(input: {
    userId: string;
    userName: string;
    userIdentifier: string;
    userRole: string;
    versionIds: string[];
    explicitlyChecked: boolean;
    ipAddress?: string;
    userAgent?: string;
  }):
    | { ok: true; recorded: TermsAcceptanceLog[]; skippedDuplicateCount: number }
    | { ok: false; status: number; error: string } {
    if (input.explicitlyChecked !== true) {
      return {
        ok: false,
        status: 400,
        error: 'Explicit user checkbox confirmation is required before recording legal acceptance.',
      };
    }

    const userId = String(input.userId || '').trim();
    const userName = String(input.userName || '').trim().slice(0, 120);
    const userIdentifier = String(input.userIdentifier || '').trim().slice(0, 160);
    const userRole = String(input.userRole || 'customer').trim().slice(0, 64);

    if (!userId || !userIdentifier) {
      return { ok: false, status: 400, error: 'Valid userId and user email/identifier are required.' };
    }

    const uniqueVersionIds = Array.from(
      new Set((Array.isArray(input.versionIds) ? input.versionIds : []).map((v) => String(v || '').trim()).filter(Boolean))
    );
    if (uniqueVersionIds.length === 0) {
      return { ok: false, status: 400, error: 'At least one active published legal document versionId is required.' };
    }

    // Validate all requested versions are currently PUBLISHED (never draft/unpublished/archived)
    const resolvedVersions: Array<{ doc: LegalDocument; ver: LegalDocumentVersion }> = [];
    for (const vId of uniqueVersionIds) {
      const ver = this.state.versions.find((v) => v.id === vId);
      if (!ver || ver.status !== 'published') {
        return {
          ok: false,
          status: 400,
          error: `Legal version "${vId}" is not an active published document and cannot be accepted.`,
        };
      }
      const doc = this.state.documents.find((d) => d.id === ver.documentId);
      if (!doc || doc.status !== 'published' || doc.activeVersionId !== ver.id) {
        return {
          ok: false,
          status: 400,
          error: `Legal version "${vId}" is no longer the active published version.`,
        };
      }
      resolvedVersions.push({ doc, ver });
    }

    const serverNowMs = Date.now();
    const serverTimestampUtc = new Date(serverNowMs).toISOString();
    const retentionMs = Math.max(1, this.state.retentionSettings.retentionDays || 30) * 86400 * 1000;
    const retentionEligibleAt = new Date(serverNowMs + retentionMs).toISOString();

    const recorded: TermsAcceptanceLog[] = [];
    let skippedDuplicateCount = 0;

    for (const { doc, ver } of resolvedVersions) {
      const alreadyExists = this.state.acceptances.some(
        (a) => a.userId === userId && a.documentVersionId === ver.id
      );
      if (alreadyExists) {
        skippedDuplicateCount += 1;
        continue;
      }

      // Mark older accepted versions for this user + document as superseded (historical evidence preserved)
      for (const prev of this.state.acceptances) {
        if (prev.userId === userId && prev.documentId === doc.id && prev.acceptanceStatus === 'accepted') {
          prev.acceptanceStatus = 'superseded';
        }
      }

      const log: TermsAcceptanceLog = {
        id: makeId('CONSENT'),
        userId,
        userName: userName || userIdentifier,
        userIdentifier,
        userRole,
        documentId: doc.id,
        documentVersionId: ver.id,
        documentType: doc.documentType,
        documentTitle: ver.title,
        acceptedVersion: ver.versionNumber,
        documentContentHash: ver.contentHash,
        acceptanceStatus: 'accepted',
        acceptedAt: serverTimestampUtc,
        ipAddress: input.ipAddress ? String(input.ipAddress).slice(0, 64) : null,
        userAgent: input.userAgent ? String(input.userAgent).slice(0, 240) : null,
        legalHold: false,
        legalHoldReason: null,
        retentionEligibleAt,
      };

      this.state.acceptances.unshift(log);
      recorded.push(log);
      void this.syncAcceptanceToPostgres(log);
    }

    if (recorded.length === 0 && skippedDuplicateCount > 0) {
      return {
        ok: false,
        status: 409,
        error: 'Duplicate consent submission blocked: this user has already accepted the specified document version(s).',
      };
    }

    this.persistState();
    return { ok: true, recorded, skippedDuplicateCount };
  }

  public setConsentLegalHold(
    consentId: string,
    legalHold: boolean,
    reason: string | undefined,
    actor: LegalActor
  ): { ok: true; record: TermsAcceptanceLog } | { ok: false; status: number; error: string } {
    const rec = this.state.acceptances.find((a) => a.id === consentId);
    if (!rec) {
      return { ok: false, status: 404, error: 'Consent record not found.' };
    }
    rec.legalHold = Boolean(legalHold);
    rec.legalHoldReason = rec.legalHold ? String(reason || 'Preserved for compliance/dispute review').slice(0, 240) : null;
    this.appendAudit(actor, 'legal.consent.legal_hold', rec.documentId, rec.documentVersionId, {
      consentId: rec.id,
      userId: rec.userId,
      legalHold: rec.legalHold,
      reason: rec.legalHoldReason,
    });
    this.persistState();
    return { ok: true, record: rec };
  }

  // =========================================================================
  // ADMIN CONSENT TRACKER (KPIs, FILTERING, PENDING USERS, HISTORY)
  // =========================================================================

  public queryConsentTracker(params: {
    registeredUsers?: RegisteredUserSummary[];
    search?: string;
    role?: string;
    documentType?: string;
    versionNumber?: number;
    status?: string; // accepted | pending | superseded | all
    dateFrom?: string;
    dateTo?: string;
    sortDir?: 'asc' | 'desc';
    page?: number;
    pageSize?: number;
  }): {
    stats: ConsentTrackerStats;
    rows: ConsentTrackerRow[];
    totalRows: number;
    page: number;
    pageSize: number;
  } {
    const publishedMandatory = this.getPublishedDocuments({ mandatoryOnly: true });
    const allPublished = this.getPublishedDocuments();
    const docTitleMap = new Map<string, string>();
    for (const d of this.state.documents) {
      docTitleMap.set(d.id, d.title);
    }

    // Build user directory combining registeredUsers + users seen in acceptance logs
    const userMap = new Map<string, RegisteredUserSummary>();
    for (const u of params.registeredUsers || []) {
      if (u?.id) {
        userMap.set(u.id, {
          id: String(u.id),
          name: String(u.name || u.email || u.id),
          email: String(u.email || ''),
          role: String(u.role || 'customer'),
        });
      }
    }
    for (const acc of this.state.acceptances) {
      if (!userMap.has(acc.userId)) {
        userMap.set(acc.userId, {
          id: acc.userId,
          name: acc.userName,
          email: acc.userIdentifier,
          role: acc.userRole,
        });
      }
    }

    // Compute user-level compliance KPIs
    const allUsers = Array.from(userMap.values());
    let totalAcceptedUsers = 0;
    let pendingUsersCount = 0;

    const acceptedByUserAndVersion = new Set(
      this.state.acceptances.map((a) => `${a.userId}::${a.documentVersionId}`)
    );

    const syntheticPendingRows: ConsentTrackerRow[] = [];

    for (const user of allUsers) {
      const applicableMandatory = publishedMandatory.filter(
        (d) =>
          d.applicableRoles.length === 0 ||
          d.applicableRoles.includes('*') ||
          d.applicableRoles.includes(user.role)
      );
      if (applicableMandatory.length === 0) continue;

      const missing = applicableMandatory.filter(
        (d) => !acceptedByUserAndVersion.has(`${user.id}::${d.versionId}`)
      );

      if (missing.length === 0) {
        totalAcceptedUsers += 1;
      } else {
        pendingUsersCount += 1;
        for (const mDoc of missing) {
          syntheticPendingRows.push({
            rowId: `pending::${user.id}::${mDoc.versionId}`,
            userId: user.id,
            userName: user.name,
            email: user.email,
            role: user.role,
            documentId: mDoc.documentId,
            documentType: mDoc.documentType,
            documentTitle: mDoc.title,
            versionId: mDoc.versionId,
            versionNumber: mDoc.versionNumber,
            documentContentHash: mDoc.contentHash,
            status: 'pending',
            acceptedAt: null,
            ipAddress: null,
            userAgent: null,
            legalHold: false,
            legalHoldReason: null,
            retentionEligibleAt: null,
          });
        }
      }
    }

    const activeVersionIdSet = new Set(allPublished.map((p) => p.versionId));
    const acceptanceRows: ConsentTrackerRow[] = this.state.acceptances.map((a) => ({
      rowId: a.id,
      userId: a.userId,
      userName: a.userName,
      email: a.userIdentifier,
      role: a.userRole,
      documentId: a.documentId,
      documentType: a.documentType,
      documentTitle: a.documentTitle || docTitleMap.get(a.documentId) || a.documentType,
      versionId: a.documentVersionId,
      versionNumber: a.acceptedVersion,
      documentContentHash: a.documentContentHash,
      status:
        a.acceptanceStatus === 'superseded' || !activeVersionIdSet.has(a.documentVersionId)
          ? 'superseded'
          : 'accepted',
      acceptedAt: a.acceptedAt,
      ipAddress: a.ipAddress || null,
      userAgent: a.userAgent || null,
      legalHold: Boolean(a.legalHold),
      legalHoldReason: a.legalHoldReason || null,
      retentionEligibleAt: a.retentionEligibleAt || null,
    }));

    const combined = [...acceptanceRows, ...syntheticPendingRows];

    const searchQ = String(params.search || '').trim().toLowerCase();
    const roleFilter = String(params.role || 'all').trim().toLowerCase();
    const docTypeFilter = String(params.documentType || 'all').trim().toLowerCase();
    const statusFilter = String(params.status || 'all').trim().toLowerCase();
    const verFilter = params.versionNumber && Number.isFinite(params.versionNumber) ? Number(params.versionNumber) : null;
    const fromMs = params.dateFrom ? Date.parse(params.dateFrom) : NaN;
    const toMs = params.dateTo ? Date.parse(`${params.dateTo}T23:59:59.999Z`) : NaN;

    const filtered = combined.filter((row) => {
      if (searchQ) {
        const hay = `${row.userId} ${row.userName} ${row.email} ${row.documentTitle}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      if (roleFilter !== 'all' && row.role.toLowerCase() !== roleFilter) return false;
      if (docTypeFilter !== 'all' && row.documentType.toLowerCase() !== docTypeFilter) return false;
      if (statusFilter !== 'all' && row.status.toLowerCase() !== statusFilter) return false;
      if (verFilter !== null && row.versionNumber !== verFilter) return false;
      if (Number.isFinite(fromMs)) {
        if (!row.acceptedAt || Date.parse(row.acceptedAt) < fromMs) return false;
      }
      if (Number.isFinite(toMs)) {
        if (!row.acceptedAt || Date.parse(row.acceptedAt) > toMs) return false;
      }
      return true;
    });

    const sortDir = params.sortDir === 'asc' ? 1 : -1;
    filtered.sort((a, b) => {
      const ta = a.acceptedAt ? Date.parse(a.acceptedAt) : 0;
      const tb = b.acceptedAt ? Date.parse(b.acceptedAt) : 0;
      if (ta !== tb) return (ta - tb) * sortDir;
      return a.userName.localeCompare(b.userName);
    });

    const page = Math.max(1, Number(params.page) || 1);
    const pageSize = Math.min(200, Math.max(5, Number(params.pageSize) || 25));
    const startIdx = (page - 1) * pageSize;
    const pagedRows = filtered.slice(startIdx, startIdx + pageSize);

    const now24hAgo = Date.now() - 24 * 3600 * 1000;
    const recentlyAcceptedCount24h = this.state.acceptances.filter(
      (a) => a.acceptedAt && Date.parse(a.acceptedAt) >= now24hAgo
    ).length;

    const totalEligibleUsers = totalAcceptedUsers + pendingUsersCount;
    const acceptancePercentage =
      totalEligibleUsers > 0 ? Math.round((totalAcceptedUsers / totalEligibleUsers) * 1000) / 10 : 100;

    return {
      stats: {
        totalRegisteredUsers: allUsers.length,
        totalAcceptedUsers,
        pendingUsers: pendingUsersCount,
        acceptancePercentage,
        totalConsentRecords: this.state.acceptances.length,
        recentlyAcceptedCount24h,
      },
      rows: pagedRows,
      totalRows: filtered.length,
      page,
      pageSize,
    };
  }

  public getUserHistoryForAdmin(userId: string): TermsAcceptanceLog[] {
    return this.state.acceptances
      .filter((a) => a.userId === userId)
      .sort((a, b) => new Date(b.acceptedAt || 0).getTime() - new Date(a.acceptedAt || 0).getTime());
  }

  // =========================================================================
  // SEPARATE XLSX EXPORT LOGGING (NEVER DELETES OR RESETS RETENTION)
  // =========================================================================

  public recordExportAttempt(
    input: {
      recordCount: number;
      filters: Record<string, unknown>;
      status: 'success' | 'failed';
      errorMessage?: string;
      fileName?: string;
    },
    actor: LegalActor
  ): LegalExportLog {
    const entry: LegalExportLog = {
      id: makeId('LEGEXP'),
      exportedById: actor.id,
      exportedByName: actor.name,
      exportedByRole: actor.role,
      exportedAt: new Date().toISOString(),
      recordCount: Math.max(0, Math.round(Number(input.recordCount) || 0)),
      filters: input.filters || {},
      status: input.status === 'failed' ? 'failed' : 'success',
      errorMessage: input.errorMessage ? String(input.errorMessage).slice(0, 300) : null,
      fileName: input.fileName ? String(input.fileName).slice(0, 160) : null,
    };

    this.state.exportLogs.unshift(entry);
    if (this.state.exportLogs.length > 2000) {
      this.state.exportLogs.length = 2000;
    }

    this.appendAudit(actor, 'legal.consent.export_xlsx', null, null, {
      exportId: entry.id,
      status: entry.status,
      recordCount: entry.recordCount,
      fileName: entry.fileName,
    });
    this.persistState();

    const client = getServerSupabaseAdmin();
    if (client) {
      void client.from('legal_export_logs').insert({
        id: entry.id,
        exported_by_id: entry.exportedById,
        exported_by_name: entry.exportedByName,
        exported_by_role: entry.exportedByRole,
        exported_at: entry.exportedAt,
        record_count: entry.recordCount,
        filters_json: entry.filters,
        status: entry.status,
        error_message: entry.errorMessage,
        file_name: entry.fileName,
      });
    }

    return entry;
  }

  public getExportLogs(limit = 100): LegalExportLog[] {
    return this.state.exportLogs.slice(0, Math.min(500, Math.max(1, limit)));
  }

  public getAuditLogs(limit = 150): LegalDocumentAuditLog[] {
    return this.state.auditLogs.slice(0, Math.min(500, Math.max(1, limit)));
  }

  // =========================================================================
  // CONFIGURABLE DATA RETENTION & LEGALLY SAFE CLEANUP ENGINE
  // =========================================================================

  public getRetentionSettings(): {
    settings: LegalRetentionSettings;
    runs: LegalRetentionRunLog[];
    eligiblePreviewCount: number;
    protectedCount: number;
  } {
    const preview = this.evaluateRetentionEligibility(Date.now());
    return {
      settings: { ...this.state.retentionSettings },
      runs: this.state.retentionRuns.slice(0, 100),
      eligiblePreviewCount: preview.eligibleIds.length,
      protectedCount: preview.preservedCount,
    };
  }

  public updateRetentionSettings(
    updates: Partial<
      Pick<
        LegalRetentionSettings,
        | 'retentionDays'
        | 'autoCleanupEnabled'
        | 'preserveActiveVersionConsents'
        | 'preserveLegalHold'
        | 'dpdpReviewAcknowledged'
        | 'dpdpReviewNotes'
      >
    >,
    actor: LegalActor
  ): { ok: true; settings: LegalRetentionSettings } | { ok: false; status: number; error: string } {
    const nextDays =
      updates.retentionDays !== undefined
        ? Math.round(Number(updates.retentionDays))
        : this.state.retentionSettings.retentionDays;
    if (!Number.isFinite(nextDays) || nextDays < 1 || nextDays > 3650) {
      return { ok: false, status: 400, error: 'Retention period must be between 1 and 3,650 days.' };
    }

    const nextDpdpAck =
      updates.dpdpReviewAcknowledged !== undefined
        ? Boolean(updates.dpdpReviewAcknowledged)
        : this.state.retentionSettings.dpdpReviewAcknowledged;
    const nextAutoCleanup =
      updates.autoCleanupEnabled !== undefined
        ? Boolean(updates.autoCleanupEnabled)
        : this.state.retentionSettings.autoCleanupEnabled;

    if (nextAutoCleanup && !nextDpdpAck) {
      return {
        ok: false,
        status: 400,
        error:
          'You must acknowledge the Indian DPDP Act 2023 & statutory retention compliance review before activating automatic deletion.',
      };
    }

    const now = new Date().toISOString();
    this.state.retentionSettings = {
      ...this.state.retentionSettings,
      retentionDays: nextDays,
      autoCleanupEnabled: nextAutoCleanup,
      preserveActiveVersionConsents:
        updates.preserveActiveVersionConsents !== undefined
          ? Boolean(updates.preserveActiveVersionConsents)
          : this.state.retentionSettings.preserveActiveVersionConsents,
      preserveLegalHold:
        updates.preserveLegalHold !== undefined
          ? Boolean(updates.preserveLegalHold)
          : this.state.retentionSettings.preserveLegalHold,
      dpdpReviewAcknowledged: nextDpdpAck,
      dpdpReviewNotes:
        updates.dpdpReviewNotes !== undefined
          ? String(updates.dpdpReviewNotes).trim().slice(0, 600)
          : this.state.retentionSettings.dpdpReviewNotes,
      updatedBy: actor.id,
      updatedAt: now,
    };

    this.appendAudit(actor, 'legal.retention.update_settings', null, null, {
      retentionDays: this.state.retentionSettings.retentionDays,
      autoCleanupEnabled: this.state.retentionSettings.autoCleanupEnabled,
      dpdpReviewAcknowledged: this.state.retentionSettings.dpdpReviewAcknowledged,
    });
    this.persistState();

    return { ok: true, settings: { ...this.state.retentionSettings } };
  }

  private evaluateRetentionEligibility(nowMs: number): {
    eligibleIds: string[];
    preservedCount: number;
  } {
    const cfg = this.state.retentionSettings;
    const activeVersionIds = new Set(
      this.state.documents
        .filter((d) => d.status === 'published' && d.activeVersionId)
        .map((d) => d.activeVersionId as string)
    );

    const eligibleIds: string[] = [];
    let preservedCount = 0;

    for (const rec of this.state.acceptances) {
      // Never delete records on legal hold
      if (cfg.preserveLegalHold && rec.legalHold) {
        preservedCount += 1;
        continue;
      }
      // Never delete consents backing currently active published versions
      if (cfg.preserveActiveVersionConsents && activeVersionIds.has(rec.documentVersionId)) {
        preservedCount += 1;
        continue;
      }

      const acceptedMs = rec.acceptedAt ? Date.parse(rec.acceptedAt) : NaN;
      const explicitEligibleMs = rec.retentionEligibleAt ? Date.parse(rec.retentionEligibleAt) : NaN;
      const computedDeadlineMs = Number.isFinite(acceptedMs)
        ? acceptedMs + Math.max(1, cfg.retentionDays) * 86400 * 1000
        : Infinity;
      const effectiveDeadlineMs = Number.isFinite(explicitEligibleMs)
        ? Math.max(explicitEligibleMs, computedDeadlineMs)
        : computedDeadlineMs;

      // Never delete records before their retention deadline
      if (nowMs >= effectiveDeadlineMs) {
        eligibleIds.push(rec.id);
      } else {
        preservedCount += 1;
      }
    }

    return { eligibleIds, preservedCount };
  }

  public runRetentionCleanup(
    actor: LegalActor,
    options?: { triggerMode?: 'scheduled' | 'manual'; nowMs?: number }
  ): LegalRetentionRunLog {
    const triggerMode = options?.triggerMode || 'manual';
    const nowMs = options?.nowMs ?? Date.now();
    const startedAt = new Date(nowMs).toISOString();
    const cfg = this.state.retentionSettings;

    if (!cfg.dpdpReviewAcknowledged) {
      const skippedRun: LegalRetentionRunLog = {
        id: makeId('LEGRET'),
        triggeredById: actor.id,
        triggeredByName: actor.name,
        triggerMode,
        startedAt,
        completedAt: new Date().toISOString(),
        retentionDaysApplied: cfg.retentionDays,
        eligibleCount: 0,
        deletedCount: 0,
        preservedCount: this.state.acceptances.length,
        status: 'skipped',
        errorMessage:
          'Cleanup skipped: DPDP Act 2023 & statutory retention compliance review has not been acknowledged.',
      };
      this.state.retentionRuns.unshift(skippedRun);
      this.persistState();
      return skippedRun;
    }

    const { eligibleIds, preservedCount } = this.evaluateRetentionEligibility(nowMs);
    const eligibleSet = new Set(eligibleIds);

    if (eligibleSet.size > 0) {
      this.state.acceptances = this.state.acceptances.filter((a) => !eligibleSet.has(a.id));
    }

    const completedAt = new Date().toISOString();
    const runLog: LegalRetentionRunLog = {
      id: makeId('LEGRET'),
      triggeredById: actor.id,
      triggeredByName: actor.name,
      triggerMode,
      startedAt,
      completedAt,
      retentionDaysApplied: cfg.retentionDays,
      eligibleCount: eligibleSet.size,
      deletedCount: eligibleSet.size,
      preservedCount,
      status: 'success',
      errorMessage: null,
    };

    this.state.retentionSettings.lastCleanupAt = completedAt;
    this.state.retentionSettings.lastDeletedCount = eligibleSet.size;
    this.state.retentionRuns.unshift(runLog);
    if (this.state.retentionRuns.length > 200) {
      this.state.retentionRuns.length = 200;
    }

    this.appendAudit(actor, 'legal.retention.run_cleanup', null, null, {
      runId: runLog.id,
      triggerMode,
      retentionDaysApplied: cfg.retentionDays,
      deletedCount: runLog.deletedCount,
      preservedCount: runLog.preservedCount,
    });
    this.persistState();

    const client = getServerSupabaseAdmin();
    if (client && eligibleIds.length > 0) {
      void client.from('terms_acceptance_logs').delete().in('id', eligibleIds);
    }

    return runLog;
  }

  /**
   * Test-only helper for simulating aged records when validating retention deadline boundaries.
   */
  public _unsafeSetRecordAgeForTests(consentId: string, acceptedAtIso: string, retentionEligibleAtIso: string): boolean {
    if (process.env.RBAC_TEST_MODE !== '1' && process.env.LEGAL_TEST_ISOLATED !== '1') {
      return false;
    }
    const rec = this.state.acceptances.find((a) => a.id === consentId);
    if (!rec) return false;
    rec.acceptedAt = acceptedAtIso;
    rec.retentionEligibleAt = retentionEligibleAtIso;
    return true;
  }
}

export const legalService = new LegalComplianceEngine();
