/**
 * Vercel Serverless Function entrypoint for Express backend APIs (/api/* and /.well-known/*).
 * Preserves full multi-domain Host resolution, CORS allowlist, cross-subdomain cookies, and RBAC enforcement.
 */
process.env.VERCEL = '1';

import { app } from '../server.ts';

export default app;
