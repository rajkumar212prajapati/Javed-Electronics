import type { AdvertisingClaimWarning, ImageCopyrightAuditItem } from '../types/compliance.ts';

interface ClaimRule {
  pattern: RegExp;
  rule: string;
  severity: 'high' | 'medium';
  suggestion: string;
}

const PROHIBITED_CLAIM_RULES: ClaimRule[] = [
  {
    pattern: /\b(india'?s\s*(no\.?\s*1|number\s*one|#1)|no\.?\s*1\s+in\s+india)\b/gi,
    rule: 'Consumer Protection Act, 2019 (Misleading Superlative Claim)',
    severity: 'high',
    suggestion: 'Remove superlative ranking unless backed by independent, verifiable published market research.',
  },
  {
    pattern: /\b(best\s+in\s+india|best\s+in\s+class|segment'?s\s+best)\b/gi,
    rule: 'ASCI Code & Consumer Protection Act, 2019 (Unsubstantiated Superlative)',
    severity: 'high',
    suggestion: 'Replace with factual, verifiable product specifications (e.g., wattage, display type, warranty duration).',
  },
  {
    pattern: /\b(guaranteed\s+lowest\s+price|lowest\s+price\s+guaranteed|cheapest\s+in\s+india)\b/gi,
    rule: 'Consumer Protection Act, 2019 (Price Comparison Claim)',
    severity: 'high',
    suggestion: 'State the actual selling price and MRP without claiming an unverified lowest-price guarantee.',
  },
  {
    pattern: /\b(100%\s*(genuine|original|authentic)|guarantees?\s+100%\s+genuine)\b/gi,
    rule: 'Consumer Protection Act, 2019 (Absolute Guarantee Claim)',
    severity: 'medium',
    suggestion: 'Use verifiable phrasing such as "Supplied with GST tax invoice and applicable manufacturer warranty" unless backed by brand-audited proof.',
  },
  {
    pattern: /\b(official\s+authorized\s+(seller|dealer|partner)|authorized\s+retail\s+dealer)\b/gi,
    rule: 'Trade Marks Act, 1999 & E-Commerce Rules, 2020 (Brand Authorization Claim)',
    severity: 'high',
    suggestion: 'Display "Authorized Dealer" only for brands where you hold a current written brand authorization letter.',
  },
  {
    pattern: /\b(guaranteed\s+(fastest|same[- ]day|instant|2[- ]hour|4[- ]hour)\s+delivery|fastest\s+delivery\s+in)\b/gi,
    rule: 'CCPA Dark Patterns & Misleading Delivery Commitment',
    severity: 'high',
    suggestion: 'Use "Estimated delivery" with clearly disclosed cutoff times and serviceable PIN conditions.',
  },
];

export function detectUnsupportedAdvertisingClaims(text: string): AdvertisingClaimWarning[] {
  const input = String(text || '');
  if (!input.trim()) return [];
  const warnings: AdvertisingClaimWarning[] = [];
  const seen = new Set<string>();

  for (const r of PROHIBITED_CLAIM_RULES) {
    r.pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = r.pattern.exec(input)) !== null) {
      const phrase = match[0].trim();
      const key = `${r.rule}:${phrase.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        warnings.push({
          phrase,
          rule: r.rule,
          severity: r.severity,
          suggestion: r.suggestion,
        });
      }
    }
  }
  return warnings;
}

const HIGH_RISK_STOCK_HOSTS = [
  'shutterstock.com',
  'gettyimages.com',
  'istockphoto.com',
  'alamy.com',
  'adobe.com',
  '123rf.com',
  'dreamstime.com',
];

const THIRD_PARTY_STOCK_HOSTS = [
  'images.unsplash.com',
  'unsplash.com',
  'images.pexels.com',
  'pexels.com',
  'pixabay.com',
  'googleusercontent.com',
];

export function auditImageCopyrightUrl(
  url: string,
  declaredLicense?: 'owned' | 'brand_authorized' | 'licensed_stock' | 'unverified'
): ImageCopyrightAuditItem {
  const clean = String(url || '').trim();
  if (!clean) {
    return {
      url: '',
      sourceType: 'unknown_external',
      riskLevel: 'warning',
      reason: 'Missing image URL.',
    };
  }
  if (declaredLicense === 'owned') {
    return {
      url: clean,
      sourceType: 'owned_upload',
      riskLevel: 'safe',
      reason: 'Marked as business-owned original photography/graphic.',
    };
  }
  if (declaredLicense === 'brand_authorized') {
    return {
      url: clean,
      sourceType: 'brand_authorized',
      riskLevel: 'safe',
      reason: 'Marked as official brand-authorized marketing asset.',
    };
  }
  if (clean.startsWith('/') || clean.startsWith('data:image/')) {
    return {
      url: clean,
      sourceType: 'owned_upload',
      riskLevel: 'safe',
      reason: 'Local/first-party uploaded asset.',
    };
  }

  try {
    const parsed = new URL(clean);
    const host = parsed.hostname.toLowerCase();
    if (HIGH_RISK_STOCK_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
      return {
        url: clean,
        sourceType: 'stock_third_party',
        riskLevel: 'high_risk',
        reason: `Commercial stock host (${host}) requires paid license proof under Copyright Act, 1957.`,
      };
    }
    if (THIRD_PARTY_STOCK_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
      return {
        url: clean,
        sourceType: 'stock_third_party',
        riskLevel: 'warning',
        reason: `External third-party stock host (${host}): verify commercial usage rights & brand trademark clearance before production.`,
      };
    }
    return {
      url: clean,
      sourceType: 'unknown_external',
      riskLevel: 'warning',
      reason: `External image host (${host}) without verified ownership or licensing record.`,
    };
  } catch {
    return {
      url: clean,
      sourceType: 'unknown_external',
      riskLevel: 'warning',
      reason: 'Unrecognized image URL format.',
    };
  }
}

export function maskAadhaarNumber(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length <= 4) return `XXXX-XXXX-${digits}`;
  return `XXXX-XXXX-${digits.slice(-4)}`;
}

export function maskBankAccountNumber(raw?: string | null): string {
  const clean = String(raw || '').replace(/\s+/g, '');
  if (!clean) return '';
  if (clean.length <= 4) return clean;
  return `${'X'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

export function maskContactIdentifier(phone?: string | null, email?: string | null): string {
  const p = String(phone || '').replace(/\D/g, '');
  if (p.length >= 4) {
    return `XXXXXX${p.slice(-4)}`;
  }
  const e = String(email || '').trim();
  if (e.includes('@')) {
    const [local, domain] = e.split('@');
    return `${local.slice(0, 2)}***@${domain}`;
  }
  return 'REDACTED';
}
