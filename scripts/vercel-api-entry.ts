/**
 * Source entry point bundled into `/api/index.mjs` for Vercel Serverless Functions.
 * Compiled by `scripts/build-vercel-api.mjs` during `npm run build` so Vercel
 * runs pure Node ESM without `.ts` relative-import resolution errors.
 */
import { app } from '../server.ts';

export default app;
