import { defineConfig, devices } from '@playwright/test';

/** Started by scripts/e2e.mjs, which prepares a separate database, API, worker and production build of the web app. */
export default defineConfig({
  testDir: './tests/e2e', timeout: 90_000, expect: { timeout: 15_000 }, fullyParallel: true, workers: 3, retries: 0, reporter: [['list']], outputDir: './test-results',
  use: { baseURL: process.env.E2E_WEB_URL ?? 'http://localhost:3100', trace: 'retain-on-failure', screenshot: 'only-on-failure', ...(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {}) },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 900 } }, testIgnore: /mobile/ }, { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile/ }],
});
