/**
 * Checked-in Vercel Serverless Function entrypoint (`api/handler.js`).
 *
 * Kept permanently in Git so Vercel CLI discovers `api/handler.js` immediately
 * when validating `vercel.json` (`functions` & `rewrites`) before running build steps.
 *
 * The compiled Express backend (`./_server.bundle.mjs`) is generated during
 * `installCommand` (`node scripts/build-vercel-api.mjs`) before `@vercel/node`
 * traces and packages this function. Files prefixed with `_` inside `api/` are
 * ignored as standalone HTTP routes by Vercel.
 */
let cachedHandler = null;

async function getServerHandler() {
  if (cachedHandler) return cachedHandler;
  const mod = await import('./_server.bundle.mjs');
  const fn = mod?.default || mod?.handler;
  if (typeof fn !== 'function') {
    throw new Error('Bundled API handler export is missing or invalid.');
  }
  cachedHandler = fn;
  return cachedHandler;
}

export default async function handler(req, res) {
  try {
    const fn = await getServerHandler();
    return await fn(req, res);
  } catch (err) {
    console.error('[Vercel API Handler Error]', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      const message =
        err instanceof Error ? err.message : 'Serverless API initialization failed.';
      res.end(
        JSON.stringify({
          ok: false,
          code: 'SERVERLESS_API_ERROR',
          error: `API server error: ${message}`,
        })
      );
    }
  }
}
