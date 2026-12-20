import fs from 'fs';
import os from 'os';
import path from 'path';

export function isServerlessRuntime(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.NETLIFY
  );
}

let resolvedDataDirCache: string | null = null;

/**
 * Returns a safe directory for reading/writing JSON state files.
 * - Uses `<cwd>/data` on persistent Node servers (local dev, Cloud Run, Docker).
 * - Falls back to `<os.tmpdir()>/javed-electronics-data` on read-only serverless
 *   environments such as Vercel Functions (`/var/task` is read-only).
 */
export function getRuntimeDataDir(): string {
  const explicitOverride = process.env.RUNTIME_DATA_DIR?.trim();
  if (explicitOverride) {
    const resolved = path.resolve(explicitOverride);
    if (!fs.existsSync(resolved)) {
      fs.mkdirSync(resolved, { recursive: true });
    }
    return resolved;
  }

  if (resolvedDataDirCache) return resolvedDataDirCache;

  const projectDataDir = path.resolve(process.cwd(), 'data');
  if (!isServerlessRuntime()) {
    resolvedDataDirCache = projectDataDir;
    return resolvedDataDirCache;
  }

  const tmpDataDir = path.join(os.tmpdir(), 'javed-electronics-data');
  try {
    if (!fs.existsSync(tmpDataDir)) {
      fs.mkdirSync(tmpDataDir, { recursive: true });
    }
    resolvedDataDirCache = tmpDataDir;
    return resolvedDataDirCache;
  } catch {
    resolvedDataDirCache = projectDataDir;
    return resolvedDataDirCache;
  }
}

/**
 * Resolves a state file path for reading (checks writable runtime dir first,
 * then falls back to bundled `<cwd>/data/<fileName>` if seeded in repo).
 */
export function resolveReadableDataFile(fileName: string): string {
  const runtimePath = path.resolve(getRuntimeDataDir(), fileName);
  if (fs.existsSync(runtimePath)) {
    return runtimePath;
  }
  const projectPath = path.resolve(process.cwd(), 'data', fileName);
  if (fs.existsSync(projectPath)) {
    return projectPath;
  }
  return runtimePath;
}

export function resolveWritableDataFile(fileName: string): string {
  return path.resolve(getRuntimeDataDir(), fileName);
}
