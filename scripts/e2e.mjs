// Runs Playwright against its own database (docchase_e2e), API (4100), worker, storage and production web build (3100).
// Development data is never touched. Pass --skip-build to reuse the last build, and any Playwright arguments after that.
// It needs a checkout of docchase-backend with its .env and installed packages: ../docchase-backend by default,
// or the folder in the BACKEND_DIR environment variable.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backend = path.resolve(frontend, process.env.BACKEND_DIR ?? '../docchase-backend');
if (!fs.existsSync(path.join(backend, '.env')) || !fs.existsSync(path.join(backend, 'node_modules'))) {
  console.error(`docchase-backend was not found or is not set up at ${backend}. Set BACKEND_DIR, or run pnpm install and pnpm setup:local there.`);
  process.exit(1);
}
const dirs = { backend, frontend };
const require = createRequire(path.join(backend, 'package.json'));
require('dotenv').config({ path: path.join(backend, '.env'), quiet: true });
const database = new URL(process.env.TEST_DATABASE_URL ?? '');
database.pathname = '/docchase_e2e';
const env = {
  ...process.env, NODE_ENV: 'development', DATABASE_URL: database.href, TEST_DATABASE_URL: '', API_PORT: '4100', API_URL: 'http://localhost:4100', WEB_URL: 'http://localhost:3100', NEXT_PUBLIC_API_URL: 'http://localhost:4100/api/v1',
  STORAGE_DIR: './storage-e2e', AUTH_RATE_LIMIT: '100000', ENABLE_DEV_TOOLS: 'true', OCR_ENABLED: 'false', NEXT_DIST_DIR: '.next-e2e', E2E_WEB_URL: 'http://localhost:3100', E2E_API_URL: 'http://localhost:4100/api/v1',
};
const args = process.argv.slice(2);
const skipBuild = args.includes('--skip-build');
const children = [];
const run = (cwd, script, extra = [], overrides = {}) => { const r = spawnSync(process.execPath, [script, ...extra], { cwd: dirs[cwd], env: { ...env, ...overrides }, stdio: 'inherit' }); if (r.status !== 0) throw new Error(`${script} failed`); };
// Each service writes to e2e-logs/<name>.log in this folder, so a failure can be traced afterwards.
const logs = path.join(frontend, 'e2e-logs');
const start = (name, cwd, script, extra = [], overrides = {}) => {
  fs.mkdirSync(logs, { recursive: true });
  const out = fs.openSync(path.join(logs, `${name}.log`), 'w');
  const c = spawn(process.execPath, [script, ...extra], { cwd: dirs[cwd], env: { ...env, ...overrides }, stdio: ['ignore', out, out] });
  children.push(c);
  return c;
};
const ready = async (url) => { for (let i = 0; i < 120; i++) { if (children.some((c) => c.exitCode !== null)) break; try { if ((await fetch(url)).status < 500) return; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 500)); } throw new Error(`${url} did not start`); };

let status = 1;
try {
  const next = 'node_modules/next/dist/bin/next';
  if (!skipBuild) { const tsc = 'node_modules/typescript/bin/tsc'; run('backend', tsc, ['-b', 'packages/types', 'packages/validation']); run('backend', tsc, ['-p', 'tsconfig.build.json']); run('frontend', tsc, ['-b', 'packages/types', 'packages/validation']); run('frontend', next, ['build'], { NODE_ENV: 'production' }); }
  run('backend', 'dist/scripts/db-create.js'); run('backend', 'dist/scripts/db-reset.js'); run('backend', 'migrate.mjs', ['up']);
  start('api', 'backend', 'dist/main.js'); start('worker', 'backend', 'dist/worker.js'); start('web', 'frontend', next, ['start', '-H', 'localhost', '-p', '3100'], { NODE_ENV: 'production' });
  await ready('http://localhost:4100/api/docs-json'); await ready('http://localhost:3100/login');
  status = spawnSync(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', ...args.filter((a) => a !== '--skip-build')], { cwd: frontend, env, stdio: 'inherit' }).status ?? 1;
} catch (error) { console.error(error.message); } finally { for (const c of children) c.kill(); }
process.exit(status);
