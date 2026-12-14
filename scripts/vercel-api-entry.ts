/**
 * Source entry point bundled into `/api/handler.js` for Vercel Serverless Functions.
 * Compiled by `scripts/build-vercel-api.mjs` during `npm run build` so Vercel
 * runs pure Node ESM without `.ts` relative-import resolution errors.
 *
 * Accepts GET, POST, PUT, PATCH, DELETE, and OPTIONS requests and normalizes
 * incoming URLs whether Vercel forwards `/api/handler?__vpath=...`, `/api/...`,
 * `/.well-known/...`, or stripped `/admin/...`.
 */
import type { IncomingMessage, ServerResponse } from 'http';
import { app } from '../server.ts';

function normalizeVercelRequestUrl(req: IncomingMessage): void {
  const rawUrl = String(req.url || '/');
  const qIdx = rawUrl.indexOf('?');
  const rawPath = qIdx === -1 ? rawUrl : rawUrl.slice(0, qIdx);
  const query = qIdx === -1 ? '' : rawUrl.slice(qIdx + 1);
  const params = new URLSearchParams(query);

  // 1. Reconstruct /.well-known/* requests forwarded via __wkpath
  if (params.has('__wkpath')) {
    const wkSub = String(params.get('__wkpath') || '').replace(/^\/+/, '');
    params.delete('__wkpath');
    const remainingQs = params.toString();
    req.url = remainingQs
      ? `/.well-known/${wkSub}?${remainingQs}`
      : `/.well-known/${wkSub}`;
    return;
  }

  // 2. Reconstruct /api/* requests forwarded via __vpath (from /api/handler?__vpath=$1)
  if (params.has('__vpath')) {
    const sub = String(params.get('__vpath') || '').replace(/^\/+/, '');
    params.delete('__vpath');
    const remainingQs = params.toString();
    const targetPath = !sub
      ? '/api'
      : sub.startsWith('api/')
        ? `/${sub}`
        : `/api/${sub}`;
    req.url = remainingQs ? `${targetPath}?${remainingQs}` : targetPath;
    return;
  }

  // 3. Fallback if Vercel invoked /api/handler directly while preserving original URL in headers
  if (
    rawPath === '/api/handler' ||
    rawPath === '/api/handler.js' ||
    rawPath === '/api/index' ||
    rawPath === '/api/index.js' ||
    rawPath === '/'
  ) {
    const origHeader = String(
      req.headers['x-vercel-original-url'] ||
        req.headers['x-original-url'] ||
        req.headers['x-forwarded-uri'] ||
        ''
    ).trim();
    if (origHeader && origHeader.startsWith('/') && !origHeader.startsWith('/api/handler')) {
      req.url = origHeader;
      return;
    }
    const qs = params.toString();
    req.url = qs ? `/api?${qs}` : '/api';
    return;
  }

  // 4. Preserve already-prefixed API / well-known / SEO routes
  if (
    rawPath === '/api' ||
    rawPath.startsWith('/api/') ||
    rawPath.startsWith('/.well-known/') ||
    rawPath === '/robots.txt' ||
    rawPath === '/sitemap.xml'
  ) {
    return;
  }

  // 5. Restore stripped /api prefix (e.g., /admin/auth/status -> /api/admin/auth/status)
  const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const qs = params.toString();
  req.url = qs ? `/api${normalizedPath}?${qs}` : `/api${normalizedPath}`;
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  normalizeVercelRequestUrl(req);
  return app(
    req as unknown as Parameters<typeof app>[0],
    res as unknown as Parameters<typeof app>[1]
  );
}
