import { defineConfig, devices } from '@playwright/test';
import { E2E_ENV, E2E_PORT } from './e2e/e2e.constants.js';

export default defineConfig({
  testDir: './e2e',
  // The tests share one database and follow a story, so they run in order.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${E2E_PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm exec tsx e2e/prepare.ts && node dist/server.js',
    url: `http://localhost:${E2E_PORT}/health/ready`,
    env: E2E_ENV,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
