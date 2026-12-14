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
import handler from './_server.bundle.mjs';

export default handler;
