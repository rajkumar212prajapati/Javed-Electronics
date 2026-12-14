/**
 * Source entry point bundled into `/api/index.js` for Vercel Serverless Functions.
 * Compiled by `scripts/build-vercel-api.mjs` during `npm run build` so Vercel
 * runs pure Node ESM without `.ts` relative-import resolution errors.
 *
 * Accepts GET, POST, PUT, PATCH, DELETE, and OPTIONS requests and normalizes
 * incoming URLs whether Vercel forwards `/api/admin/...` or strips `/api` to `/admin/...`.
 */
import type { IncomingMessage, ServerResponse } from 'http';
import { app } from '../server.ts';

function normalizeVercelRequestUrl(req: IncomingMessage): void {
  const rawUrl = String(req.url || '/');
  const qIdx = rawUrl.indexOf('?');
  const rawPath = qIdx === -1 ? rawUrl : rawUrl.slice(0, qIdx);
  const query = qIdx === -1 ? '' : rawUrl.slice(qIdx);

  if (
    rawPath === '/api' ||
    rawPath.startsWith('/api/') ||
    rawPath.startsWith('/.well-known/') ||
    rawPath === '/robots.txt' ||
    rawPath === '/sitemap.xml'
  ) {
    return;
  }

  if (rawPath === '/' || rawPath === '/index.js' || rawPath === '/index.mjs') {
    const params = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query);
    const forwardedPath = params.get('path') || params.get('slug') || '';
    if (forwardedPath) {
      params.delete('path');
      params.delete('slug');
      const cleanSub = forwardedPath.replace(/^\/+/, '');
      const remainingQs = params.toString();
      const targetPrefix = cleanSub.startsWith('.well-known/')
        ? `/${cleanSub}`
        : cleanSub.startsWith('api/')
          ? `/${cleanSub}`
          : `/api/${cleanSub}`;
      req.url = remainingQs ? `${targetPrefix}?${remainingQs}` : targetPrefix;
      return;
    }
    req.url = `/api${query}`;
    return;
  }

  const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  req.url = `/api${normalizedPath}${query}`;
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  normalizeVercelRequestUrl(req);
  return app(req as unknown as Parameters<typeof app>[0], res as unknown as Parameters<typeof app>[1]);
}
