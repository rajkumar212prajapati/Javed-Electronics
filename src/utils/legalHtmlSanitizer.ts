/**
 * Strict Allowlist Sanitizer & Structured Safe AST Parser for Legal Rich-Text HTML.
 * - Works identically in Node.js (server.ts) and Browser (React).
 * - Blocks scripts, iframes, SVGs, event handlers (on*), inline styles, and unsafe URL schemes.
 * - Enables safe React node rendering without raw HTML injection.
 */

const ALLOWED_TAGS = new Set([
  'h2',
  'h3',
  'h4',
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'ul',
  'ol',
  'li',
  'a',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'blockquote',
  'hr',
  'div',
  'span',
]);

const VOID_TAGS = new Set(['br', 'hr']);

const DANGEROUS_BLOCK_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'form',
  'input',
  'textarea',
  'button',
  'select',
  'meta',
  'link',
  'base',
];

export function isSafeLegalHref(rawHref: string): boolean {
  const trimmed = String(rawHref || '').trim();
  if (!trimmed) return false;
  // Decode HTML entities or control chars that could obscure javascript:
  const cleaned = trimmed.replace(/[\u0000-\u001F\u007F\s]+/g, '').toLowerCase();
  if (
    cleaned.startsWith('https://') ||
    cleaned.startsWith('http://') ||
    cleaned.startsWith('mailto:') ||
    cleaned.startsWith('tel:')
  ) {
    return true;
  }
  return false;
}

export function escapeHtmlText(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function unescapeBasicEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

/**
 * Sanitizes rich-text HTML strictly to the legal document allowlist.
 * Safe to invoke on both the Express server (before hashing/persisting) and client.
 */
export function sanitizeLegalHtml(rawHtml: string): string {
  let html = String(rawHtml || '').trim();
  if (!html) return '';

  // 1. Remove HTML comments
  html = html.replace(/<!--[\s\S]*?-->/g, '');

  // 2. Strip dangerous container blocks completely including inner content
  for (const tag of DANGEROUS_BLOCK_TAGS) {
    const blockRe = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
    const singleRe = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    html = html.replace(blockRe, '').replace(singleRe, '');
  }

  // 3. Filter remaining tags strictly against ALLOWED_TAGS and strip unsafe attributes
  html = html.replace(/<(\/?)([a-zA-Z0-9-]+)([^>]*)>/g, (_match, slash: string, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      return '';
    }
    if (slash === '/') {
      return VOID_TAGS.has(tag) ? '' : `</${tag}>`;
    }
    if (VOID_TAGS.has(tag)) {
      return `<${tag} />`;
    }
    if (tag === 'a') {
      const hrefMatch =
        rawAttrs.match(/\bhref\s*=\s*"([^"]*)"/i) ||
        rawAttrs.match(/\bhref\s*=\s*'([^']*)'/i) ||
        rawAttrs.match(/\bhref\s*=\s*([^\s>]+)/i);
      const rawHref = hrefMatch ? unescapeBasicEntities(hrefMatch[1]) : '';
      if (isSafeLegalHref(rawHref)) {
        return `<a href="${escapeHtmlText(rawHref.trim())}" target="_blank" rel="noopener noreferrer">`;
      }
      return '<a>';
    }
    return `<${tag}>`;
  });

  return html.trim();
}

/**
 * Extracts normalized plain text from sanitized legal HTML for search & hashing summary.
 */
export function extractPlainTextFromLegalHtml(html: string): string {
  const sanitized = sanitizeLegalHtml(html);
  const withBreaks = sanitized
    .replace(/<\/(p|h2|h3|h4|li|tr|blockquote|div)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(td|th)>/gi, ' | ')
    .replace(/<[^>]+>/g, '');
  return unescapeBasicEntities(withBreaks)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface LegalHtmlAstNode {
  type: 'element' | 'text';
  tag?: string;
  href?: string;
  text?: string;
  children?: LegalHtmlAstNode[];
}

/**
 * Parses sanitized legal HTML into a safe AST so React can render legal documents
 * via React.createElement with ZERO raw HTML injection.
 */
export function parseSanitizedLegalHtmlToAst(rawHtml: string): LegalHtmlAstNode[] {
  const clean = sanitizeLegalHtml(rawHtml);
  const root: LegalHtmlAstNode = { type: 'element', tag: 'root', children: [] };
  const stack: LegalHtmlAstNode[] = [root];

  const tokenRe = /<(\/?)([a-z0-9]+)([^>]*)>|([^<]+)/gi;
  let match: RegExpExecArray | null;

  const NO_WHITESPACE_CHILDREN_TAGS = new Set([
    'table',
    'thead',
    'tbody',
    'tfoot',
    'tr',
    'colgroup',
    'ul',
    'ol',
  ]);

  while ((match = tokenRe.exec(clean)) !== null) {
    const [, closingSlash, rawTag, rawAttrs, textChunk] = match;

    if (textChunk !== undefined) {
      const decoded = unescapeBasicEntities(textChunk);
      const parentTag = stack[stack.length - 1].tag || '';
      if (decoded && !(NO_WHITESPACE_CHILDREN_TAGS.has(parentTag) && !decoded.trim())) {
        stack[stack.length - 1].children!.push({ type: 'text', text: decoded });
      }
      continue;
    }

    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) continue;

    if (closingSlash === '/') {
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    if (VOID_TAGS.has(tag)) {
      stack[stack.length - 1].children!.push({ type: 'element', tag, children: [] });
      continue;
    }

    const node: LegalHtmlAstNode = { type: 'element', tag, children: [] };
    if (tag === 'a' && rawAttrs) {
      const hrefMatch = rawAttrs.match(/\bhref="([^"]*)"/i);
      const hrefVal = hrefMatch ? unescapeBasicEntities(hrefMatch[1]) : '';
      if (isSafeLegalHref(hrefVal)) {
        node.href = hrefVal;
      }
    }
    stack[stack.length - 1].children!.push(node);
    stack.push(node);
  }

  return root.children || [];
}
