import { defineConfig } from '@playwright/test';
import { CLOCK_CONTROL_URL, MERCADOPAGO_STUB_PORT } from './stubs/settings.ts';

/**
 * T-E6-14 on the 2 GB server: the scenarios of the load test (load/load.spec.ts) plus the one that adds big photo
 * uploads and a backup (load-limits/limits.spec.ts), against the production stack with its memory limits
 * (load-limits/compose.yml, started beforehand by load-limits/run.sh) instead of the e2e backend on the host.
 */
export default defineConfig({
  testDir: '.',
  testMatch: ['load/load.spec.ts', 'load-limits/limits.spec.ts', 'tests/admin.setup.ts'],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 900_000,
  expect: { timeout: 60_000 },
  reporter: [['list']],
  use: {
    baseURL: 'https://localhost:8443',
    ignoreHTTPSErrors: true,
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
  },
  projects: [
    { name: 'setup', testMatch: /admin\.setup\.ts/ },
    { name: 'load', testMatch: /(load|limits)\.spec\.ts/, dependencies: ['setup'] },
  ],
  webServer: [
    {
      command: 'node stubs/server.ts',
      url: `http://127.0.0.1:${String(MERCADOPAGO_STUB_PORT)}/__e2e/health`,
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: 'node load-limits/clock-stub.ts',
      url: CLOCK_CONTROL_URL,
      reuseExistingServer: true,
      timeout: 30_000,
    },
  ],
});
