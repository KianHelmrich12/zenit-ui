import { defineConfig, devices } from '@playwright/test';

/**
 * Eigener Lauf fuer die Interaktionstests auf Port 4320, damit die
 * Screenshot-Suite auf 4310 ungestoert daneben laufen kann. Die Tests nutzen
 * nur relative Adressen ueber `baseURL` und laufen deshalb auch mit, wenn die
 * Standard-Konfiguration sie einsammelt.
 */
const PORT = Number(process.env['E2E_PORT'] ?? 4320);
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: 'e2e',
  testMatch: 'interaktion.spec.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // A test.only committed by mistake would shrink the CI run to one green test.
  forbidOnly: !!process.env['CI'],
  // In CI an HTML report and a trace of every failed test; report and results get folders
  // of their own, so this run does not clear those of the other suites.
  reporter: process.env['CI']
    ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/interaktion' }]]
    : [['list']],
  outputDir: 'test-results/interaktion',
  use: {
    trace: process.env['CI'] ? 'retain-on-failure' : 'off',
    ...devices['Desktop Chrome'],
    baseURL: BASE_URL,
    // Native date and time fields render in the browser language: on an en-US runner
    // 12/31/2026 and 03:30 AM instead of 31.12.2026 and 03:30 (the baselines).
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    reducedMotion: 'reduce',
    deviceScaleFactor: 1,
  },
  projects: [{ name: 'chromium' }],
  webServer: {
    command: `npx ng serve ui-demo --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 300_000,
  },
});
